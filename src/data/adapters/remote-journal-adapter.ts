import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  BodyMetric,
  DietLogEntry,
  ExerciseSession,
  JournalStore,
  MealSlot,
  Routine,
  RoutineItem,
  TrainedExercise,
  WorkoutLog,
  WorkoutSet,
} from "@/domain";
import { EMPTY_JOURNAL_STORE, JOURNAL_STORE_VERSION, isDemoId } from "@/domain";
import { buildExerciseHistory, listTrainedExercises } from "@/domain";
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
import {
  describeError,
  isTransportFailure,
  JournalDataError,
  pickErrorFields,
  TransportFailure,
} from "@/data/sync/transport-error";

import type { JournalAdapter, JournalPageOptions } from "./journal-adapter";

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

/** 导入每批条数（M6-5）：100 条既避开请求体上限，也让失败能定位到「哪一批」。 */
export const IMPORT_BATCH_SIZE = 100;

/**
 * PostgREST 对 `numeric` 有时给字符串（大数保精度），有时给 number。
 * 聚合列一律过一遍 `numberOf`，别让界面拿到 "1020.00" 这种字符串去做比较。
 */
function numberOf(value: unknown): number {
  const parsed = typeof value === "string" ? Number(value) : (value as number);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * RPC 函数还没建出来（0002 迁移未执行）的两种错误形状：
 * Postgres 的 42883（undefined_function）与 PostgREST 的 PGRST202。
 * 遇到它们要**退回旧写法**，而不是把「数据库没升级」当成保存失败。
 */
function isMissingFunction(error: unknown): boolean {
  const { code } = pickErrorFields(error);
  if (code === "42883" || code === "PGRST202") return true;
  return /could not find the function|function .* does not exist/i.test(describeError(error));
}

/** M6-6：`exercise_records` RPC 的行 → 域里的 `ExerciseSession`（口径见 0003 与 progress.ts）。 */
function mapExerciseSession(row: Record<string, unknown>): ExerciseSession {
  return {
    workoutId: String(row.workout_id),
    date: String(row.date),
    createdAt: String(row.created_at),
    setCount: numberOf(row.set_count),
    reps: numberOf(row.reps),
    volumeKg: numberOf(row.volume_kg),
    topSetKg: numberOf(row.top_set_kg),
    topSetReps: numberOf(row.top_set_reps),
    bestSetVolumeKg: numberOf(row.best_set_volume_kg),
    maxReps: numberOf(row.max_reps),
    estimatedOneRmKg: row.estimated_one_rm_kg == null ? null : numberOf(row.estimated_one_rm_kg),
  };
}

/** M6-6：`exercise_summary` RPC 的行 → `TrainedExercise`。 */
function mapTrainedExercise(row: Record<string, unknown>): TrainedExercise {
  return {
    exerciseId: String(row.exercise_id),
    sessions: numberOf(row.sessions),
    setCount: numberOf(row.set_count),
    volumeKg: numberOf(row.volume_kg),
    topSetKg: numberOf(row.top_set_kg),
    maxReps: numberOf(row.max_reps),
    lastDate: String(row.last_date),
  };
}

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

  async function fail(message: string, cause: unknown, table?: string): Promise<never> {
    const detail = describeError(cause);
    const text = detail === "未知错误" ? message : `${message}（${detail}）`;
    // 断网时把「够不着服务器」标出来，离线队列才认得出该入队。
    // 否则用户只会看到一句「保存训练记录失败（[object Object]）」，记录却没进队列。
    if (isTransportFailure(cause)) throw new TransportFailure(text, { cause });
    // 云端拒绝：人话不变，但把 code / status / hint 带出来（M5-3），
    // 否则诊断页上「429 限流」和「42501 权限」永远长得一样。
    throw new JournalDataError(text, { cause, table, ...pickErrorFields(cause) });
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

  /**
   * 分页边界：Supabase 的 `.range(from, to)` 是**闭区间**。
   * limit=0 时 to=-1，PostgREST 会返回空数组而不是报错（本地实现同样给空）。
   */
  function pageBounds(options: JournalPageOptions): { from: number; to: number } {
    const from = Math.max(0, Math.floor(options.offset ?? 0));
    const limit = Math.max(0, Math.floor(options.limit));
    return { from, to: from + limit - 1 };
  }

  async function readWorkoutsPage(options: JournalPageOptions): Promise<WorkoutLog[]> {
    const uid = await ownerId();
    const { from, to } = pageBounds(options);
    let query = client.from("workouts").select(WORKOUT_COLUMNS).eq("owner_id", uid);
    if (options.since) query = query.gte("date", options.since);
    const { data, error } = await query
      .order("date", { ascending: false })
      // 同一天可能有多条：加 created_at 兜底，翻页才不会在两页之间来回漂
      .order("created_at", { ascending: false })
      .range(from, to);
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

  /**
   * `save_workout` RPC（M6-4）：主表 + 组次一次写完。
   *
   * 为什么带 `missing` 三态：0002 迁移还没在项目里执行时，函数不存在会报
   * `PGRST202 / 42883`。这时**不能**让保存直接失败——数据库还没升级不该等于
   * 功能坏掉，所以退回到原来的多次往返写法。迁移执行后自动切到 1 次往返。
   *
   * 注意 revision 语义与 0002 一致：`revision: null` = 新建；有值 = 乐观锁更新，
   * 0 行返回 conflict（不覆盖别人）。
   */
  async function saveWorkoutRpc(
    uid: string,
    log: WorkoutLog,
    expectedRevision: number | null,
  ): Promise<{ status: "ok"; revision: number } | { status: "conflict" } | { status: "missing" }> {
    if (typeof client.rpc !== "function") return { status: "missing" };
    const { data, error } = await client.rpc("save_workout", {
      p_workout: {
        id: log.id,
        date: log.date,
        session_name: log.sessionName,
        duration_min: durationOrNull(log.durationMin),
        note: log.note,
        revision: expectedRevision,
        created_at: log.createdAt,
        updated_at: log.updatedAt,
      },
      p_sets: log.sets.map((set, index) => ({
        position: index,
        exercise_id: set.exerciseId,
        reps: set.reps,
        weight_kg: set.weightKg,
        rpe: set.rpe ?? null,
      })),
    });
    if (error) {
      if (isMissingFunction(error)) return { status: "missing" };
      await fail("保存训练记录失败", error);
    }
    const row = (data ?? {}) as { status?: string; revision?: number };
    if (row.status === "conflict") return { status: "conflict" };
    return {
      status: "ok",
      revision: typeof row.revision === "number" ? row.revision : (expectedRevision ?? 0) + 1,
    };
  }

  /** `save_routine` RPC（M6-4）：计划 + 条目一次写完；缺函数时返回 missing 由调用方回退。 */
  async function saveRoutineRpc(
    routine: Routine,
    expectedRevision: number | null,
  ): Promise<{ status: "ok"; revision: number } | { status: "conflict" } | { status: "missing" }> {
    if (typeof client.rpc !== "function") return { status: "missing" };
    const { data, error } = await client.rpc("save_routine", {
      p_routine: {
        id: routine.id,
        name: routine.name,
        note: routine.note,
        revision: expectedRevision,
        created_at: routine.createdAt,
        updated_at: routine.updatedAt,
      },
      p_items: routine.items.map((item, index) => ({
        position: index,
        exercise_id: item.exerciseId,
        target_sets: item.targetSets,
        target_reps: item.targetReps,
        note: item.note,
      })),
    });
    if (error) {
      if (isMissingFunction(error)) return { status: "missing" };
      await fail("保存训练计划失败", error);
    }
    const row = (data ?? {}) as { status?: string; revision?: number };
    if (row.status === "conflict") return { status: "conflict" };
    return {
      status: "ok",
      revision: typeof row.revision === "number" ? row.revision : (expectedRevision ?? 0) + 1,
    };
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

  async function fetchDietEntriesPage(options: JournalPageOptions): Promise<DietLogEntry[]> {
    const uid = await ownerId();
    const { from, to } = pageBounds(options);
    let query = client.from("diet_entries").select(DIET_COLUMNS).eq("owner_id", uid);
    if (options.since) query = query.gte("date", options.since);
    const { data, error } = await query
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, to);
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

    async listWorkoutsPage(options: JournalPageOptions) {
      return readWorkoutsPage(options);
    },

    async listWorkoutDates() {
      const uid = await ownerId();
      const { data, error } = await client
        .from("workouts")
        .select("id, date")
        .eq("owner_id", uid)
        .order("date", { ascending: false });
      if (error) return fail("读取训练日期失败", error, "workouts");
      return ((data ?? []) as { id: string; date: string }[]).map((row) => ({
        date: row.date,
        demo: isDemoId(row.id),
      }));
    },

    async listWorkoutHistory(workoutId: string) {
      const uid = await ownerId();
      const { data, error } = await client
        .from("workout_history")
        .select("revision, snapshot, created_at")
        .eq("owner_id", uid)
        .eq("workout_id", workoutId)
        .order("revision", { ascending: false });
      if (error) return fail("读取训练历史版本失败", error, "workout_history");
      return ((data ?? []) as { revision: number; snapshot: Row; created_at: string }[]).map((row) => ({
        revision: row.revision,
        snapshot: toWorkout(row.snapshot),
        createdAt: row.created_at,
      }));
    },

    async listExerciseRecords(exerciseId: string, options?: { today?: string }) {
      const args: Record<string, unknown> = { p_exercise_id: exerciseId };
      if (options?.today) args.p_today = options.today;
      const { data, error } = await client.rpc("exercise_records", args);
      if (error) {
        // 0003 还没执行：退回「拉全量 + 本地同一份纯函数」，读数口径不变、只是多下载。
        if (isMissingFunction(error)) return buildExerciseHistory(await readWorkouts(), exerciseId, options);
        return fail("读取动作历史失败", error, "workout_sets");
      }
      return ((data ?? []) as Record<string, unknown>[]).map(mapExerciseSession);
    },

    async listExerciseSummary(options?: { today?: string }) {
      const args: Record<string, unknown> = {};
      if (options?.today) args.p_today = options.today;
      const { data, error } = await client.rpc("exercise_summary", args);
      if (error) {
        if (isMissingFunction(error)) return listTrainedExercises(await readWorkouts(), options);
        return fail("读取进度汇总失败", error, "workout_sets");
      }
      return ((data ?? []) as Record<string, unknown>[]).map(mapTrainedExercise);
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
      const rpc = await saveWorkoutRpc(uid, log, null);
      if (rpc.status === "ok") return { ...log, revision: rpc.revision };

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

      // M6-4：迁移已执行时 1 次 RPC；没执行时自动退回「update + 两组次请求」。
      const rpc = await saveWorkoutRpc(uid, next, existing.revision);
      if (rpc.status === "ok") return { ...next, revision: rpc.revision };
      if (rpc.status === "conflict") return null;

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
      if (existing && workoutFingerprint(existing) !== workoutFingerprint(log)) {
        // 断网重放可能只写成功了一半（主行已落、组次没落）。同一个 id、同一个
        // revision、同样的日期/主题，说明就是这次重放，而不是别的设备改过——
        // 这种情况按「补齐」处理，否则队列会永远卡在 conflict。
        const sameInsert =
          existing.revision === log.revision &&
          existing.date === log.date &&
          existing.sessionName === log.sessionName;
        if (!sameInsert) return "conflict";
      }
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

    async listDietEntriesPage(options: JournalPageOptions) {
      return fetchDietEntriesPage(options);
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
      const rpc = await saveRoutineRpc(routine, null);
      if (rpc.status === "ok") return { ...routine, revision: rpc.revision };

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

      // M6-4：迁移已执行时 1 次 RPC；没执行时退回「update + 两组条目请求」。
      const rpc = await saveRoutineRpc(next, existing.revision);
      if (rpc.status === "ok") return { ...next, revision: rpc.revision };
      if (rpc.status === "conflict") return null;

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
      if (existing && routineFingerprint(existing) !== routineFingerprint(routine)) {
        // 同 restoreWorkout：同 id + 同 revision + 同名 = 本次重放的半截写入，补齐而不是判冲突。
        const sameInsert = existing.revision === routine.revision && existing.name === routine.name;
        if (!sameInsert) return "conflict";
      }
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
      // M6-4：0002 的 clear_journal 一次清四张主表（子表 cascade）；没执行时退回串行 delete。
      if (typeof client.rpc === "function") {
        const { error } = await client.rpc("clear_journal");
        if (!error) return;
        if (!isMissingFunction(error)) await fail("清空云端记录失败", error);
      }
      for (const table of ["workouts", "body_metrics", "diet_entries", "routines"] as const) {
        const { error } = await client.from(table).delete().eq("owner_id", uid);
        if (error) await fail(`清空 ${table} 失败`, error);
      }
    },

    async previewJournalImport(text: string): Promise<JournalImportPreview> {
      const parsed = parseJournalFile(text);
      if (!parsed.ok) return parsed;
      return { ok: true, fromVersion: parsed.fromVersion, counts: parsed.counts, skipped: parsed.skipped };
    },

    async importJournalText(text: string): Promise<ImportSummary> {
      const parsed = parseJournalFile(text);
      if (!parsed.ok) return parsed;
      const uid = await ownerId();
      const store = parsed.store;

      await clearAll();

      /*
       * M6-5：按表分批写，而不是一条一次 insert。
       * 1000 条记录 = 1000 次训练 + 上千组次；一条一请求是 2000+ 次往返，
       * 手机上能跑十几分钟。每批 100 条既避开 PostgREST 请求体上限，
       * 也让失败能定位到「这一批的哪几条」。
       *
       * 仍然**不是事务**：中途失败会留下半份数据，所以文案继续说实话。
       */
      const failures: string[] = [];

      const workouts = Object.values(store.workouts);
      await insertBatches(
        "workouts",
        workouts.map((log) => ({
          owner_id: uid,
          id: log.id,
          date: log.date,
          session_name: log.sessionName,
          duration_min: durationOrNull(log.durationMin),
          note: log.note,
          revision: log.revision,
          created_at: log.createdAt,
          updated_at: log.updatedAt,
        })),
        "训练记录",
        (row) => String(row.id),
        failures,
      );

      // 组次要在训练之后：外键指向 workouts。
      await insertBatches(
        "workout_sets",
        workouts.flatMap((log) =>
          log.sets.map((set, index) => ({
            owner_id: uid,
            workout_id: log.id,
            position: index,
            exercise_id: set.exerciseId,
            reps: set.reps,
            weight_kg: set.weightKg,
            rpe: set.rpe ?? null,
          })),
        ),
        "组次",
        (row) => String(row.workout_id),
        failures,
      );

      await insertBatches(
        "body_metrics",
        Object.values(store.bodyMetrics).map((metric) => ({
          owner_id: uid,
          id: metric.id,
          date: metric.date,
          weight_kg: metric.weightKg,
          waist_cm: metric.waistCm,
          body_fat_pct: metric.bodyFatPct,
          note: metric.note,
          revision: metric.revision,
          created_at: metric.createdAt,
        })),
        "身体指标",
        (row) => String(row.id),
        failures,
      );

      await insertBatches(
        "diet_entries",
        Object.values(store.dietEntries).map((entry) => ({
          owner_id: uid,
          id: entry.id,
          date: entry.date,
          slot: entry.slot,
          food_id: entry.foodId,
          grams: entry.grams,
          created_at: entry.createdAt,
        })),
        "饮食记录",
        (row) => String(row.id),
        failures,
      );

      const routines = Object.values(store.routines);
      await insertBatches(
        "routines",
        routines.map((routine) => ({
          owner_id: uid,
          id: routine.id,
          name: routine.name,
          note: routine.note,
          revision: routine.revision,
          created_at: routine.createdAt,
          updated_at: routine.updatedAt,
        })),
        "训练计划",
        (row) => String(row.id),
        failures,
      );

      await insertBatches(
        "routine_items",
        routines.flatMap((routine) =>
          routine.items.map((item, index) => ({
            owner_id: uid,
            routine_id: routine.id,
            position: index,
            exercise_id: item.exerciseId,
            target_sets: item.targetSets,
            target_reps: item.targetReps,
            note: item.note,
          })),
        ),
        "计划动作",
        (row) => String(row.routine_id),
        failures,
      );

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

  /**
   * 导入分批写（M6-5）：每批 100 条。
   *
   * 失败分两种：
   * - 服务端拒绝（约束/权限）：记下这一批的 id，**继续后面的批次**，最后一起汇报；
   * - 断网：后面的批次也一定失败，立刻抛（`fail` 会包成 TransportFailure），
   *   别让用户对着 20 个「网络断了」的重复错误发呆。
   */
  async function insertBatches(
    table: string,
    rows: Record<string, unknown>[],
    label: string,
    idOf: (row: Record<string, unknown>) => string,
    failures: string[],
  ): Promise<void> {
    for (let start = 0; start < rows.length; start += IMPORT_BATCH_SIZE) {
      const batch = rows.slice(start, start + IMPORT_BATCH_SIZE);
      const { error } = await client.from(table).insert(batch);
      if (!error) continue;
      failures.push(...batch.map(idOf));
      if (isTransportFailure(error)) await fail(`导入${label}失败`, error);
    }
  }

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
