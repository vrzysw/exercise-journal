import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  BodyMetric,
  DietLogEntry,
  JournalStore,
  MealSlot,
  Routine,
  RoutineItem,
  WorkoutLog,
  WorkoutSet,
} from "@/domain";
import { EMPTY_JOURNAL_STORE, JOURNAL_STORE_VERSION } from "@/domain";
import type {
  BodyMetricInput,
  DietEntryInput,
  ImportMergeSummary,
  ImportSummary,
  JournalImportPreview,
  RoutineInput,
  WorkoutInput,
} from "@/data/repositories/journal.local";
import type { CsvKind } from "@/data/storage/journal-transfer";
import {
  describeMergeCounts,
  mergeJournalStores,
  parseJournalFile,
  serializeJournal,
  toCsv,
} from "@/data/storage/journal-transfer";
import { describeError, isTransportFailure, TransportFailure } from "@/data/sync/transport-error";

import type { JournalAdapter } from "./journal-adapter";

/**
 * Supabase 实现（M3-3）。
 *
 * 三条约定，与 `docs/14-backend.md` 的表结构一一对应：
 * 1. **snake_case 只出现在这一层**：`session_name` ↔ `sessionName`，页面永远看不到下划线；
 * 2. **乐观锁用 `revision`**：更新时 `where id = ? and revision = ?`，影响 0 行 → 返回 null（"记录不在了或已被别的设备改过"）；
 * 3. **没登录就抛人话**，不返回空数组假装成功——否则用户会以为"云端的记录都没了"。
 *
 * 单测用假的 client 注入（`createRemoteJournalAdapter(fake)`），所以这里不直接 import `@/lib/supabase/*`。
 */

type Row = Record<string, unknown>;

const WORKOUT_COLUMNS =
  "id, date, session_name, duration_min, note, created_at, updated_at, revision, sets:workout_sets(exercise_id, reps, weight_kg, rpe, position)";
const BODY_COLUMNS = "id, date, weight_kg, waist_cm, body_fat_pct, note, created_at, revision";
const DIET_COLUMNS = "id, date, slot, food_id, grams, created_at";
const ROUTINE_COLUMNS = "id, name, note, created_at, updated_at, revision, items:routine_items(exercise_id, target_sets, target_reps, note, position)";

export const NOT_SIGNED_IN_MESSAGE = "还没登录：云端模式需要先登录（或者切回本机模式）。";

function numeric(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

function optionalNumeric(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  return Number(value);
}

function optionalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function toSet(row: Row): WorkoutSet {
  return {
    exerciseId: String(row.exercise_id),
    reps: numeric(row.reps),
    weightKg: numeric(row.weight_kg),
    rpe: optionalNumeric(row.rpe),
  };
}

function toWorkout(row: Row): WorkoutLog {
  const rawSets = Array.isArray(row.sets) ? (row.sets as Row[]) : [];
  const sets = rawSets
    .slice()
    .sort((a, b) => numeric(a.position) - numeric(b.position))
    .map(toSet);
  return {
    id: String(row.id),
    date: String(row.date),
    sessionName: String(row.session_name),
    durationMin: optionalNumeric(row.duration_min),
    note: optionalText(row.note),
    sets,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    revision: numeric(row.revision) || 1,
  };
}

function toBodyMetric(row: Row): BodyMetric {
  return {
    id: String(row.id),
    date: String(row.date),
    weightKg: optionalNumeric(row.weight_kg),
    waistCm: optionalNumeric(row.waist_cm),
    bodyFatPct: optionalNumeric(row.body_fat_pct),
    note: optionalText(row.note),
    createdAt: String(row.created_at),
    revision: numeric(row.revision) || 1,
  };
}

function toDietEntry(row: Row): DietLogEntry {
  return {
    id: String(row.id),
    date: String(row.date),
    slot: String(row.slot) as MealSlot,
    foodId: String(row.food_id),
    grams: numeric(row.grams),
    createdAt: String(row.created_at),
  };
}

function toRoutine(row: Row): Routine {
  const rawItems = Array.isArray(row.items) ? (row.items as Row[]) : [];
  const items: RoutineItem[] = rawItems
    .slice()
    .sort((a, b) => numeric(a.position) - numeric(b.position))
    .map((item) => ({
      exerciseId: String(item.exercise_id),
      targetSets: numeric(item.target_sets),
      targetReps: numeric(item.target_reps),
      note: optionalText(item.note),
    }));
  return {
    id: String(row.id),
    name: String(row.name),
    note: optionalText(row.note),
    items,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    revision: numeric(row.revision) || 1,
  };
}

/** 只比内容，不比时间戳与 revision（与本地实现同一套语义）。 */
function workoutFingerprint(log: WorkoutLog): string {
  return JSON.stringify([
    log.id,
    log.date,
    log.sessionName,
    log.durationMin,
    log.note,
    log.sets.map((set) => [set.exerciseId, set.reps, set.weightKg, set.rpe ?? null]),
  ]);
}

function bodyFingerprint(metric: BodyMetric): string {
  return JSON.stringify([metric.id, metric.date, metric.weightKg, metric.waistCm, metric.bodyFatPct, metric.note]);
}

function dietFingerprint(entry: DietLogEntry): string {
  return JSON.stringify([entry.id, entry.date, entry.slot, entry.foodId, entry.grams]);
}

function routineFingerprint(routine: Routine): string {
  return JSON.stringify([
    routine.id,
    routine.name,
    routine.note,
    routine.items.map((item) => [item.exerciseId, item.targetSets, item.targetReps, item.note ?? null]),
  ]);
}

function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function createRemoteJournalAdapter(client: SupabaseClient): JournalAdapter {
  // 取当前用户 id 时**先读本地会话**（`getSession()` 只读存储、不发请求），
  // 读不到才回退到 `getUser()`（要发请求）。
  // 为什么：断网时 `getUser()` 必然失败，若直接据此抛「还没登录」，
  // 离线新增就永远进不了队列——而这正是 M3-4 离线写穿要解决的事。
  async function ownerId(): Promise<string> {
    const { data: session } = await client.auth.getSession();
    const fromSession = session.session?.user?.id;
    if (fromSession) return fromSession;

    const { data, error } = await client.auth.getUser();
    if (error || !data.user) throw new Error(NOT_SIGNED_IN_MESSAGE);
    return data.user.id;
  }

  async function fail(message: string, cause: unknown): Promise<never> {
    const detail = describeError(cause);
    const text = detail === "未知错误" ? message : `${message}（${detail}）`;
    // 断网时把「够不着服务器」标出来，离线队列才认得出该入队。
    // 否则用户只会看到一句「保存训练记录失败（[object Object]）」，记录却没进队列。
    if (isTransportFailure(cause)) throw new TransportFailure(text, { cause });
    throw new Error(text);
  }

  async function readWorkouts(): Promise<WorkoutLog[]> {
    const uid = await ownerId();
    const { data, error } = await client
      .from("workouts")
      .select(WORKOUT_COLUMNS)
      .eq("owner_id", uid)
      .order("date", { ascending: false });
    if (error) await fail("读训练记录失败", error);
    return ((data ?? []) as Row[]).map(toWorkout);
  }

  async function readRoutines(): Promise<Routine[]> {
    const uid = await ownerId();
    const { data, error } = await client
      .from("routines")
      .select(ROUTINE_COLUMNS)
      .eq("owner_id", uid)
      .order("updated_at", { ascending: false });
    if (error) await fail("读训练计划失败", error);
    return ((data ?? []) as Row[]).map(toRoutine);
  }

  async function workoutRows(uid: string, log: WorkoutLog): Promise<Row[]> {
    return log.sets.map((set, index) => ({
      owner_id: uid,
      workout_id: log.id,
      position: index,
      exercise_id: set.exerciseId,
      reps: set.reps,
      weight_kg: set.weightKg,
      rpe: set.rpe ?? null,
    }));
  }

  async function saveWorkoutSets(uid: string, log: WorkoutLog): Promise<void> {
    const { error: clearError } = await client.from("workout_sets").delete().eq("owner_id", uid).eq("workout_id", log.id);
    if (clearError) await fail("写组次失败", clearError);
    const rows = await workoutRows(uid, log);
    if (rows.length === 0) return;
    const { error } = await client.from("workout_sets").insert(rows);
    if (error) await fail("写组次失败", error);
  }

  /**
   * 时长写进云端前必须归一：表上有 `duration_min between 1 and 600`，
   * 而界面允许「不填」（= 0）。留着 0 会让 insert 被约束直接拒掉——
   * 离线队列里那条就永远重放失败（2026-11-30 线上事故的真因）。
   */
  function durationOrNull(minutes: number | null | undefined): number | null {
    if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) return null;
    return Math.round(minutes);
  }

  async function upsertWorkout(uid: string, log: WorkoutLog): Promise<"restored" | "failed"> {
    const { error } = await client.from("workouts").upsert(
      {
        owner_id: uid,
        id: log.id,
        date: log.date,
        session_name: log.sessionName,
        duration_min: durationOrNull(log.durationMin),
        note: log.note,
        revision: log.revision,
        created_at: log.createdAt,
        updated_at: log.updatedAt,
      },
      { onConflict: "owner_id,id" },
    );
    // 这里原来写 `return "failed"`，把约束错误吞成一句空话：
    // 队列只知道"失败了"，用户只看到"云端拒绝了这条训练记录"，查不出是哪条约束。
    // 现在原样抛出（断网会变成 TransportFailure，其它错误带 PostgREST 原文）。
    if (error) await fail("保存训练记录失败", error);
    await saveWorkoutSets(uid, log);
    return "restored";
  }

  // 下面四个是「自引用」的替身：对象字面量里的方法用 `this` 的话，
  // 解构调用（`const { updateWorkout } = adapter`）就会丢 this。用闭包函数最稳。
  async function fetchWorkout(id: string): Promise<WorkoutLog | null> {
    const uid = await ownerId();
    const { data, error } = await client
      .from("workouts")
      .select(WORKOUT_COLUMNS)
      .eq("owner_id", uid)
      .eq("id", id)
      .maybeSingle();
    if (error) await fail("读训练记录失败", error);
    return data ? toWorkout(data as Row) : null;
  }

  async function fetchBodyMetrics(): Promise<BodyMetric[]> {
    const uid = await ownerId();
    const { data, error } = await client
      .from("body_metrics")
      .select(BODY_COLUMNS)
      .eq("owner_id", uid)
      .order("date", { ascending: false });
    if (error) await fail("读身体指标失败", error);
    return ((data ?? []) as Row[]).map(toBodyMetric);
  }

  async function fetchRoutine(id: string): Promise<Routine | null> {
    const uid = await ownerId();
    const { data, error } = await client
      .from("routines")
      .select(ROUTINE_COLUMNS)
      .eq("owner_id", uid)
      .eq("id", id)
      .maybeSingle();
    if (error) await fail("读训练计划失败", error);
    return data ? toRoutine(data as Row) : null;
  }

  async function fetchDietEntries(): Promise<DietLogEntry[]> {
    const uid = await ownerId();
    const { data, error } = await client
      .from("diet_entries")
      .select(DIET_COLUMNS)
      .eq("owner_id", uid)
      .order("date", { ascending: false });
    if (error) await fail("读饮食条目失败", error);
    return ((data ?? []) as Row[]).map(toDietEntry);
  }

  async function clearAll(): Promise<void> {
    const uid = await ownerId();
    for (const table of ["workouts", "body_metrics", "diet_entries", "routines"] as const) {
      const { error } = await client.from(table).delete().eq("owner_id", uid);
      if (error) await fail(`清空 ${table} 失败`, error);
    }
  }

  const adapter: JournalAdapter = {
    // ── 初始化 ────────────────────────────────────────────────────────────
    /** 云端没有演示数据：不往用户账号里塞假记录。 */
    async ensureSeeded() {
      return;
    },

    async getJournalStore(): Promise<JournalStore> {
      const uid = await ownerId();
      const [workouts, body, diet, routines] = await Promise.all([
        readWorkouts(),
        client.from("body_metrics").select(BODY_COLUMNS).eq("owner_id", uid).order("date", { ascending: false }),
        client.from("diet_entries").select(DIET_COLUMNS).eq("owner_id", uid).order("date", { ascending: false }),
        readRoutines(),
      ]);
      if (body.error) await fail("读身体指标失败", body.error);
      if (diet.error) await fail("读饮食条目失败", diet.error);

      const store: JournalStore = {
        ...EMPTY_JOURNAL_STORE,
        version: JOURNAL_STORE_VERSION,
        workouts: {},
        bodyMetrics: {},
        dietEntries: {},
        routines: {},
      };
      for (const log of workouts) store.workouts[log.id] = log;
      for (const row of (body.data ?? []) as Row[]) {
        const metric = toBodyMetric(row);
        store.bodyMetrics[metric.id] = metric;
      }
      for (const row of (diet.data ?? []) as Row[]) {
        const entry = toDietEntry(row);
        store.dietEntries[entry.id] = entry;
      }
      for (const routine of routines) store.routines[routine.id] = routine;
      return store;
    },

    // ── 训练记录 ──────────────────────────────────────────────────────────
    async listWorkouts() {
      return readWorkouts();
    },

    /**
     * 轻量清单（docs/17 #35）：只 select「认得出是哪条」的少数列。
     * 以前迁移卡片用四个 `list*` 拉全量（含所有组次），点开数据页就要下载整本日志。
     */
    async listJournalLabels() {
      const uid = await ownerId();
      const [workouts, dietEntries, bodyMetrics, routines] = await Promise.all([
        client
          .from("workouts")
          .select("id,date,session_name")
          .eq("owner_id", uid)
          .order("date", { ascending: false }),
        client.from("diet_entries").select("id,date").eq("owner_id", uid),
        client.from("body_metrics").select("id,date").eq("owner_id", uid),
        client.from("routines").select("id,name").eq("owner_id", uid),
      ]);

      for (const result of [workouts, dietEntries, bodyMetrics, routines]) {
        if (result.error) await fail("读取云端清单失败", result.error);
      }

      return {
        workouts: (workouts.data ?? []).map((row) => ({
          id: String(row.id),
          date: String(row.date),
          sessionName: String(row.session_name ?? ""),
        })),
        dietEntries: (dietEntries.data ?? []).map((row) => ({
          id: String(row.id),
          date: String(row.date),
        })),
        bodyMetrics: (bodyMetrics.data ?? []).map((row) => ({
          id: String(row.id),
          date: String(row.date),
        })),
        routines: (routines.data ?? []).map((row) => ({ id: String(row.id), name: String(row.name) })),
      };
    },

    async getWorkoutById(id: string) {
      const uid = await ownerId();
      const { data, error } = await client
        .from("workouts")
        .select(WORKOUT_COLUMNS)
        .eq("owner_id", uid)
        .eq("id", id)
        .maybeSingle();
      if (error) await fail("读训练记录失败", error);
      return data ? toWorkout(data as Row) : null;
    },

    async createWorkout(input: WorkoutInput) {
      const uid = await ownerId();
      if (!input.sets || input.sets.length === 0) throw new Error("至少记一组再保存。");
      const now = new Date().toISOString();
      const log: WorkoutLog = {
        id: newId("w"),
        date: input.date,
        sessionName: input.sessionName.trim(),
        durationMin: input.durationMin ?? null,
        note: optionalText(input.note ?? null),
        sets: input.sets.map((set) => ({
          exerciseId: set.exerciseId,
          reps: Math.round(set.reps),
          weightKg: Math.round(set.weightKg * 100) / 100,
          rpe: set.rpe ?? null,
        })),
        createdAt: now,
        updatedAt: now,
        revision: 1,
      };
      const { error } = await client.from("workouts").insert({
        owner_id: uid,
        id: log.id,
        date: log.date,
        session_name: log.sessionName,
        duration_min: durationOrNull(log.durationMin),
        note: log.note,
        revision: log.revision,
      });
      if (error) await fail("保存训练记录失败", error);
      await saveWorkoutSets(uid, log);
      return log;
    },

    async updateWorkout(id: string, input: WorkoutInput) {
      const uid = await ownerId();
      const existing = await fetchWorkout(id);
      if (!existing) return null;

      const next: WorkoutLog = {
        ...existing,
        date: input.date,
        sessionName: input.sessionName.trim(),
        durationMin: input.durationMin ?? null,
        note: optionalText(input.note ?? null),
        sets: input.sets.map((set) => ({ exerciseId: set.exerciseId, reps: Math.round(set.reps), weightKg: set.weightKg, rpe: set.rpe ?? null })),
        updatedAt: new Date().toISOString(),
        revision: existing.revision + 1,
      };

      const { data, error } = await client
        .from("workouts")
        .update({
          date: next.date,
          session_name: next.sessionName,
          duration_min: durationOrNull(next.durationMin),
          note: next.note,
          revision: next.revision,
          updated_at: next.updatedAt,
        })
        .eq("owner_id", uid)
        .eq("id", id)
        .eq("revision", existing.revision)
        .select("id");
      if (error) await fail("保存训练记录失败", error);
      if (!data || (data as Row[]).length === 0) return null;

      await saveWorkoutSets(uid, next);
      return next;
    },

    async deleteWorkout(id: string) {
      const uid = await ownerId();
      const { error } = await client.from("workouts").delete().eq("owner_id", uid).eq("id", id);
      // 断网必须抛，不能返回 false：返回 false 时离线队列分不清「删失败了」和「网络断了」，
      // 这条删除就既进不了队列、也不会被重放。
      if (error) await fail("删除训练记录失败", error);
      return true;
    },

    async restoreWorkout(log: WorkoutLog) {
      const uid = await ownerId();
      const existing = await fetchWorkout(log.id);
      if (existing && workoutFingerprint(existing) !== workoutFingerprint(log)) return "conflict";
      return upsertWorkout(uid, log);
    },

    // ── 身体指标 ──────────────────────────────────────────────────────────
    async listBodyMetrics() {
      const uid = await ownerId();
      const { data, error } = await client
        .from("body_metrics")
        .select(BODY_COLUMNS)
        .eq("owner_id", uid)
        .order("date", { ascending: false });
      if (error) await fail("读身体指标失败", error);
      return ((data ?? []) as Row[]).map(toBodyMetric);
    },

    async createBodyMetric(input: BodyMetricInput) {
      const uid = await ownerId();
      const now = new Date().toISOString();
      const metric: BodyMetric = {
        id: newId("b"),
        date: input.date,
        weightKg: input.weightKg ?? null,
        bodyFatPct: input.bodyFatPct ?? null,
        waistCm: input.waistCm ?? null,
        note: optionalText(input.note ?? null),
        createdAt: now,
        revision: 1,
      };
      const { error } = await client.from("body_metrics").insert({
        owner_id: uid,
        id: metric.id,
        date: metric.date,
        weight_kg: metric.weightKg,
        waist_cm: metric.waistCm,
        body_fat_pct: metric.bodyFatPct,
        note: metric.note,
        revision: metric.revision,
      });
      if (error) await fail("保存身体指标失败", error);
      return metric;
    },

    async updateBodyMetric(id: string, input: BodyMetricInput) {
      const uid = await ownerId();
      const existing = (await fetchBodyMetrics()).find((metric) => metric.id === id);
      if (!existing) return null;
      const next: BodyMetric = {
        ...existing,
        date: input.date,
        weightKg: input.weightKg ?? null,
        bodyFatPct: input.bodyFatPct ?? null,
        waistCm: input.waistCm ?? null,
        note: optionalText(input.note ?? null),
        revision: existing.revision + 1,
      };
      const { data, error } = await client
        .from("body_metrics")
        .update({
          date: next.date,
          weight_kg: next.weightKg,
          waist_cm: next.waistCm,
          body_fat_pct: next.bodyFatPct,
          note: next.note,
          revision: next.revision,
          updated_at: new Date().toISOString(),
        })
        .eq("owner_id", uid)
        .eq("id", id)
        .eq("revision", existing.revision)
        .select("id");
      if (error) await fail("保存身体指标失败", error);
      if (!data || (data as Row[]).length === 0) return null;
      return next;
    },

    async deleteBodyMetric(id: string) {
      const uid = await ownerId();
      const { error } = await client.from("body_metrics").delete().eq("owner_id", uid).eq("id", id);
      if (error) await fail("删除身体指标失败", error);
      return true;
    },

    async restoreBodyMetric(metric: BodyMetric) {
      const uid = await ownerId();
      const existing = (await fetchBodyMetrics()).find((item) => item.id === metric.id);
      if (existing && bodyFingerprint(existing) !== bodyFingerprint(metric)) return "conflict";
      const { error } = await client.from("body_metrics").upsert(
        {
          owner_id: uid,
          id: metric.id,
          date: metric.date,
          weight_kg: metric.weightKg,
          waist_cm: metric.waistCm,
          body_fat_pct: metric.bodyFatPct,
          note: metric.note,
          revision: metric.revision,
          created_at: metric.createdAt,
        },
        { onConflict: "owner_id,id" },
      );
      return error ? "failed" : "restored";
    },

    // ── 饮食条目 ──────────────────────────────────────────────────────────
    async listDietEntries() {
      return fetchDietEntries();
    },

    async createDietEntry(input: DietEntryInput) {
      const uid = await ownerId();
      const entry: DietLogEntry = {
        id: newId("d"),
        date: input.date,
        slot: input.slot,
        foodId: input.foodId,
        grams: Math.round(input.grams),
        createdAt: new Date().toISOString(),
      };
      const { error } = await client.from("diet_entries").insert({
        owner_id: uid,
        id: entry.id,
        date: entry.date,
        slot: entry.slot,
        food_id: entry.foodId,
        grams: entry.grams,
      });
      if (error) await fail("保存饮食条目失败", error);
      return entry;
    },

    async deleteDietEntry(id: string) {
      const uid = await ownerId();
      const { error } = await client.from("diet_entries").delete().eq("owner_id", uid).eq("id", id);
      if (error) await fail("删除饮食条目失败", error);
      return true;
    },

    async restoreDietEntry(entry: DietLogEntry) {
      const uid = await ownerId();
      const existing = (await adapter.listDietEntries()).find((item) => item.id === entry.id);
      if (existing && dietFingerprint(existing) !== dietFingerprint(entry)) return "conflict";
      const { error } = await client.from("diet_entries").upsert(
        {
          owner_id: uid,
          id: entry.id,
          date: entry.date,
          slot: entry.slot,
          food_id: entry.foodId,
          grams: entry.grams,
          created_at: entry.createdAt,
        },
        { onConflict: "owner_id,id" },
      );
      return error ? "failed" : "restored";
    },

    // ── 训练计划 ──────────────────────────────────────────────────────────
    async listRoutines() {
      return readRoutines();
    },

    async getRoutineById(id: string) {
      const uid = await ownerId();
      const { data, error } = await client
        .from("routines")
        .select(ROUTINE_COLUMNS)
        .eq("owner_id", uid)
        .eq("id", id)
        .maybeSingle();
      if (error) await fail("读训练计划失败", error);
      return data ? toRoutine(data as Row) : null;
    },

    async createRoutine(input: RoutineInput) {
      const uid = await ownerId();
      const now = new Date().toISOString();
      const routine: Routine = {
        id: newId("r"),
        name: input.name.trim(),
        note: optionalText(input.note ?? null),
        items: input.items.map((item) => ({
          exerciseId: item.exerciseId,
          targetSets: Math.round(item.targetSets),
          targetReps: Math.round(item.targetReps),
          note: optionalText(item.note ?? null),
        })),
        createdAt: now,
        updatedAt: now,
        revision: 1,
      };
      const { error } = await client.from("routines").insert({
        owner_id: uid,
        id: routine.id,
        name: routine.name,
        note: routine.note,
        revision: routine.revision,
      });
      if (error) await fail("保存训练计划失败", error);
      await saveRoutineItems(uid, routine);
      return routine;
    },

    async updateRoutine(id: string, input: RoutineInput) {
      const uid = await ownerId();
      const existing = await fetchRoutine(id);
      if (!existing) return null;
      const next: Routine = {
        ...existing,
        name: input.name.trim(),
        note: optionalText(input.note ?? null),
        items: input.items.map((item) => ({
          exerciseId: item.exerciseId,
          targetSets: Math.round(item.targetSets),
          targetReps: Math.round(item.targetReps),
          note: optionalText(item.note ?? null),
        })),
        updatedAt: new Date().toISOString(),
        revision: existing.revision + 1,
      };
      const { data, error } = await client
        .from("routines")
        .update({ name: next.name, note: next.note, revision: next.revision, updated_at: next.updatedAt })
        .eq("owner_id", uid)
        .eq("id", id)
        .eq("revision", existing.revision)
        .select("id");
      if (error) await fail("保存训练计划失败", error);
      if (!data || (data as Row[]).length === 0) return null;
      await saveRoutineItems(uid, next);
      return next;
    },

    async deleteRoutine(id: string) {
      const uid = await ownerId();
      const { error } = await client.from("routines").delete().eq("owner_id", uid).eq("id", id);
      if (error) await fail("删除训练计划失败", error);
      return true;
    },

    async restoreRoutine(routine: Routine) {
      const uid = await ownerId();
      const existing = await fetchRoutine(routine.id);
      if (existing && routineFingerprint(existing) !== routineFingerprint(routine)) return "conflict";
      const { error } = await client.from("routines").upsert(
        {
          owner_id: uid,
          id: routine.id,
          name: routine.name,
          note: routine.note,
          revision: routine.revision,
          created_at: routine.createdAt,
          updated_at: routine.updatedAt,
        },
        { onConflict: "owner_id,id" },
      );
      if (error) return "failed";
      await saveRoutineItems(uid, routine);
      return "restored";
    },

    // ── 清空与搬运 ────────────────────────────────────────────────────────
    async clearJournal() {
      const uid = await ownerId();
      for (const table of ["workouts", "body_metrics", "diet_entries", "routines"] as const) {
        const { error } = await client.from(table).delete().eq("owner_id", uid);
        if (error) await fail(`清空 ${table} 失败`, error);
      }
    },

    async previewJournalImport(text: string): Promise<JournalImportPreview> {      const parsed = parseJournalFile(text);
      if (!parsed.ok) return parsed;
      return { ok: true, fromVersion: parsed.fromVersion, counts: parsed.counts, skipped: parsed.skipped };
    },

    async importJournalText(text: string): Promise<ImportSummary> {
      const parsed = parseJournalFile(text);
      if (!parsed.ok) return parsed;
      const uid = await ownerId();
      const store = parsed.store;

      await clearAll();

      const failures: string[] = [];
      for (const log of Object.values(store.workouts)) {
        const outcome = await upsertWorkout(uid, log);
        if (outcome === "failed") failures.push(log.id);
      }
      for (const metric of Object.values(store.bodyMetrics)) {
        const { error } = await client.from("body_metrics").insert({
          owner_id: uid,
          id: metric.id,
          date: metric.date,
          weight_kg: metric.weightKg,
          waist_cm: metric.waistCm,
          body_fat_pct: metric.bodyFatPct,
          note: metric.note,
          revision: metric.revision,
          created_at: metric.createdAt,
        });
        if (error) failures.push(metric.id);
      }
      for (const entry of Object.values(store.dietEntries)) {
        const { error } = await client.from("diet_entries").insert({
          owner_id: uid,
          id: entry.id,
          date: entry.date,
          slot: entry.slot,
          food_id: entry.foodId,
          grams: entry.grams,
          created_at: entry.createdAt,
        });
        if (error) failures.push(entry.id);
      }
      for (const routine of Object.values(store.routines)) {
        const { error } = await client.from("routines").insert({
          owner_id: uid,
          id: routine.id,
          name: routine.name,
          note: routine.note,
          revision: routine.revision,
          created_at: routine.createdAt,
          updated_at: routine.updatedAt,
        });
        if (error) {
          failures.push(routine.id);
          continue;
        }
        await saveRoutineItems(uid, routine);
      }

      if (failures.length > 0) {
        throw new Error(
          `导入中断：已清空云端，但有 ${failures.length} 条没写进去（${failures.slice(0, 3).join("、")}…）。导入是覆盖式的，用同一份文件重试不会重复。`,
        );
      }

      return { ok: true, fromVersion: parsed.fromVersion, counts: parsed.counts, skipped: parsed.skipped, wrote: "ok" };
    },

    /**
     * 合并导入（docs/17 #14）：先算出"两份的并集"，再走覆盖式写入。
     *
     * 为什么不逐条 insert：覆盖式写入自带"先清后写"，不会留下半份数据；
     * 而内容已经是并集，所以对用户的效果就是合并。
     */
    async mergeJournalText(text: string): Promise<ImportMergeSummary> {
      const parsed = parseJournalFile(text);
      if (!parsed.ok) return parsed;
      const existing = await adapter.getJournalStore();
      const merged = mergeJournalStores(existing, parsed.store);
      const written = await adapter.importJournalText(serializeJournal(merged.store));
      if (!written.ok) return written;
      return {
        ...written,
        merged: merged.counts,
        summary: describeMergeCounts(merged.counts),
      };
    },

    async exportJournalText(exportedAt?: string) {
      return serializeJournal(await adapter.getJournalStore(), exportedAt);
    },

    async exportJournalCsv(kind: CsvKind) {
      return toCsv(kind, await adapter.getJournalStore());
    },

    /** 云端没有 v1 本地备份这回事。 */
    async getLegacyBackupInfo() {
      return { exists: false, at: null, expiresAt: null };
    },
  };

  return adapter;

  async function saveRoutineItems(uid: string, routine: Routine): Promise<void> {
    const { error: clearError } = await client.from("routine_items").delete().eq("owner_id", uid).eq("routine_id", routine.id);
    if (clearError) await fail("写计划动作失败", clearError);
    if (routine.items.length === 0) return;
    const rows = routine.items.map((item, index) => ({
      owner_id: uid,
      routine_id: routine.id,
      position: index,
      exercise_id: item.exerciseId,
      target_sets: item.targetSets,
      target_reps: item.targetReps,
      note: item.note,
    }));
    const { error } = await client.from("routine_items").insert(rows);
    if (error) await fail("写计划动作失败", error);
  }
}
