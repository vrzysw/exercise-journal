import type {
  BodyMetric,
  DietLogEntry,
  ExerciseId,
  Id,
  IsoDate,
  JournalStore,
  MealSlot,
  Routine,
  RoutineItem,
  WorkoutLog,
  WorkoutSet,
} from "@/domain";
import { EMPTY_JOURNAL_STORE } from "@/domain";
import { JOURNAL_SEED } from "@/data/mock/journal-seed";
import {
  backupInfo,
  clearStore,
  isSeeded,
  markSeeded,
  readStore,
  writeStore,
  type WriteOutcome,
} from "@/data/storage/journal-storage";
import {
  describeMergeCounts,
  mergeJournalStores,
  parseJournalFile,
  serializeJournal,
  toCsv,
  type CsvKind,
  type MergeCounts,
} from "@/data/storage/journal-transfer";
import { getFoodById } from "./nutrition";
import { getExerciseById } from "./exercises";

/**
 * 日志仓储（写）。与 library 域的三个仓储最大的不同：
 *   1. 它们只读，这里可写；
 *   2. 它们的实现是"遍历一个数组"，这里是"读一份 store → 改 → 写回"；
 *   3. 全部是 async —— 现在返回 Promise 纯属免费，将来接 Supabase 时
 *      调用方（客户端组件）已经习惯 await，不用改结构。
 *
 * 页面禁止越过这一层直接碰 localStorage。
 */

/* ------------------------------------------------------------------ *
 * 输入类型
 * ------------------------------------------------------------------ */

export interface WorkoutSetInput {
  exerciseId: Id;
  reps: number;
  weightKg: number;
  rpe?: number;
}

export interface WorkoutInput {
  date: IsoDate;
  sessionName: string;
  sets: WorkoutSetInput[];
  durationMin: number;
  note?: string | null;
}

export interface BodyMetricInput {
  date: IsoDate;
  weightKg: number;
  bodyFatPct?: number | null;
  waistCm?: number | null;
  note?: string | null;
}

/**
 * 记一条饮食的入参。
 *
 * 只收外键 + 克数：宏量营养素一律由 `Food` 现算，不接受调用方传进来的数字。
 * 理由跟训练记录一样——一旦允许传，就会出现"页面算的"和"库里算的"两份真值，
 * 而它们迟早不一致（100g 鸡胸到底 106 还是 165 kcal，全看哪份先写进去）。
 */
export interface DietEntryInput {
  date: IsoDate;
  slot: MealSlot;
  foodId: string;
  grams: number;
}

/**
 * 存一份计划的入参。
 *
 * `items` 只收「练什么 + 几组 + 几次」：重量不进计划（见 `RoutineItem` 的注释）。
 * 校验放在数据层而不是表单里，理由与训练记录一致——页面可以有多个入口，
 * 数据层只有一个，坏数据只能从这里进库。
 */
export interface RoutineInput {
  name: string;
  note?: string | null;
  items: readonly { exerciseId: string; targetSets: number; targetReps: number; note?: string | null }[];
}

/* ------------------------------------------------------------------ *
 * 工具
 * ------------------------------------------------------------------ */

function newId(prefix: string): string {
  // 原型阶段不引 uuid 依赖：时间戳 + 随机后缀，冲突概率在单机场景下忽略不计
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const nowIso = (): string => new Date().toISOString();

/**
 * 写失败时说给用户听的话。
 * 这里刻意写"能怎么办"而不写"出错了"：本地存储失败的两种原因，
 * 用户各有一件事可以做（换窗口 / 清点空间），不说就是他反复点保存。
 */
const STORAGE_FAILURE_MESSAGE: Record<Exclude<WriteOutcome, "ok">, string> = {
  unavailable:
    "这个浏览器不让本站保存数据（无痕模式、或站点数据被禁用），这条记录没能保存。换普通窗口打开，或允许本站存数据后再试——填的内容还在页面上，别关。",
  quota:
    "浏览器本地存储满了，这条记录没能保存。先删掉几条旧日志、或在浏览器里清一下本站数据，再点保存——填的内容还在页面上，别关。",
};

/**
 * 用户主动写入必须"要么真存上，要么当场报错"。
 * 静默失败是最坏的：用户以为记下了，关掉页面就没了（M0-3 之前就是这个行为）。
 */
function persistOrThrow(store: JournalStore): void {
  const outcome = writeStore(store);
  if (outcome === "ok") return;
  throw new Error(STORAGE_FAILURE_MESSAGE[outcome]);
}

/** 后台写入（播种、清理）失败不打扰用户，但要能被测试看见 */
function persistQuietly(store: JournalStore): WriteOutcome {
  return writeStore(store);
}

/** date 降序；同一天按 createdAt 降序（同一天练两次时后记的在上） */
function byDateDesc<T extends { date: string; createdAt: string }>(a: T, b: T): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.createdAt < b.createdAt ? 1 : -1;
}

function removeKey<T>(record: Record<string, T>, id: string): Record<string, T> {
  const next = { ...record };
  delete next[id];
  return next;
}

/* ------------------------------------------------------------------ *
 * 播种（只播一次）
 * ------------------------------------------------------------------ */

/**
 * 首次访问时写入示例数据，让"列表 → 详情"这条链立刻可见。
 * `markSeeded` 之后永不再播：用户删光示例数据是他的自由，不该被塞回来。
 */
export async function ensureSeeded(): Promise<void> {
  if (isSeeded()) return;
  const current = readStore();
  const isEmpty =
    Object.keys(current.workouts).length === 0 &&
    Object.keys(current.bodyMetrics).length === 0 &&
    Object.keys(current.dietEntries).length === 0 &&
    // 计划也是用户数据：只有「先写了计划」的库不是空库，别拿示例数据盖掉它
    Object.keys(current.routines).length === 0;
  if (isEmpty) persistQuietly(JOURNAL_SEED);
  markSeeded();
}

/* ------------------------------------------------------------------ *
 * 读
 * ------------------------------------------------------------------ */

export async function getJournalStore(): Promise<JournalStore> {
  return readStore();
}

export async function listWorkouts(): Promise<readonly WorkoutLog[]> {
  return Object.values(readStore().workouts).sort(byDateDesc);
}

export async function getWorkoutById(id: string): Promise<WorkoutLog | null> {
  return readStore().workouts[id] ?? null;
}

export async function listBodyMetrics(): Promise<readonly BodyMetric[]> {
  return Object.values(readStore().bodyMetrics).sort(byDateDesc);
}

/** 饮食日志本阶段只读（见 docs/07-journal.md 的范围说明） */
export async function listDietEntries(): Promise<readonly DietLogEntry[]> {
  return Object.values(readStore().dietEntries).sort(byDateDesc);
}

/* ------------------------------------------------------------------ *
 * 写
 * ------------------------------------------------------------------ */

/**
 * 时长的两种"没有值"写法：0 与空白。统一成 null。
 *
 * 为什么不是留着 0：云端表上有 `duration_min between 1 and 600` 的约束，
 * 0 会被 PostgREST 直接拒掉（2026-11-30 的线上事故：断网记一笔时长填 0，
 * 联网重放永远失败、队列永久卡住）。本地也跟着归一，才不至于"本机能看、云端上传不上去"。
 */
function normalizeDuration(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

export async function createWorkout(input: WorkoutInput): Promise<WorkoutLog> {
  if (!input.date) throw new Error("训练日期不能为空");
  if (!input.sessionName.trim()) throw new Error("训练主题不能为空");
  if (input.sets.length === 0) throw new Error("至少要有一组");
  const sets: WorkoutSet[] = input.sets.map((s) => ({
    exerciseId: s.exerciseId,
    reps: s.reps,
    weightKg: s.weightKg,
    ...(typeof s.rpe === "number" ? { rpe: s.rpe } : {}),
  }));

  const log: WorkoutLog = {
    id: newId("w"),
    date: input.date,
    sessionName: input.sessionName.trim(),
    sets,
    durationMin: normalizeDuration(input.durationMin),
    note: input.note?.trim() ? input.note.trim() : null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    revision: 1,
  };

  const store = readStore();
  persistOrThrow({ ...store, workouts: { ...store.workouts, [log.id]: log } });
  return log;
}

export async function updateWorkout(id: string, input: WorkoutInput): Promise<WorkoutLog | null> {
  const store = readStore();
  const existing = store.workouts[id];
  if (!existing) return null;

  const next: WorkoutLog = {
    ...existing,
    date: input.date,
    sessionName: input.sessionName.trim(),
    sets: input.sets.map((s) => ({
      exerciseId: s.exerciseId,
      reps: s.reps,
      weightKg: s.weightKg,
      ...(typeof s.rpe === "number" ? { rpe: s.rpe } : {}),
    })),
    durationMin: normalizeDuration(input.durationMin),
    note: input.note?.trim() ? input.note.trim() : null,
    updatedAt: nowIso(),
    revision: (existing.revision ?? 1) + 1,
  };

  persistOrThrow({ ...store, workouts: { ...store.workouts, [id]: next } });
  return next;
}

export async function deleteWorkout(id: string): Promise<boolean> {
  const store = readStore();
  if (!store.workouts[id]) return false;
  return persistQuietly({ ...store, workouts: removeKey(store.workouts, id) }) === "ok";
}

/**
 * 撤销删除：把整条记录原样放回去。
 *
 * 为什么不用 createWorkout 重新建一条：那会换掉 id（详情页链接失效）
 * 并且把 createdAt / 历史 updatedAt 洗成"现在"。撤销的语义是"当我没删过"，
 * 所以原样写回，一个字段都不动。
 *
 * 三种结果：
 *   "restored" —— 放回去了（原本就没被删也算，幂等）；
 *   "conflict" —— 同 id 已经有另一条记录，拒绝覆盖（正常流程不可能出现，
 *                 出现了说明别的标签页刚写了同名 id，让它赢）；
 *   "failed"   —— 浏览器不让写（无痕 / 配额满），撤销失败，界面要如实说。
 */
export async function restoreWorkout(log: WorkoutLog): Promise<"restored" | "conflict" | "failed"> {
  const store = readStore();
  const existing = store.workouts[log.id];
  if (existing && fingerprint(existing) !== fingerprint(log)) return "conflict";
  const outcome = persistQuietly({ ...store, workouts: { ...store.workouts, [log.id]: log } });
  return outcome === "ok" ? "restored" : "failed";
}

/**
 * 记录指纹：把一条训练日志压成可比对的字符串。
 *
 * 只比"内容"，不比"什么时候写的"：`updatedAt` 刻意排除在外。
 * 反例是真实会发生的——两个标签页打开同一条记录，一个什么都没改就点了保存，
 * 时间戳变了、内容没变；如果指纹含时间戳，撤销就会被误判成冲突，
 * 用户明明只改了纸张上的折角，却被拒绝恢复。
 *
 * `revision` 同理不进指纹：版本号是"改了几次"的计数，不是内容本身。
 */
function fingerprint(log: WorkoutLog): string {
  return JSON.stringify([
    log.id,
    log.date,
    log.sessionName,
    log.durationMin,
    log.note,
    log.createdAt,
    log.sets.map((s) => [s.exerciseId, s.reps, s.weightKg, s.rpe ?? null]),
  ]);
}

/**
 * 身体指标入参归一化。
 *
 * 抽成一个函数是因为 create 与 update 都要校验：两份校验迟早会漂移，
 * 而「体脂 700%」这种脏数据一旦落库，趋势图的纵轴就被它拉成一条直线。
 */
function normalizeBodyMetricInput(input: BodyMetricInput) {
  if (!input.date) throw new Error("测量日期不能为空");
  if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) throw new Error("体重必须是正数");

  const bodyFatPct = input.bodyFatPct ?? null;
  if (bodyFatPct != null && (!Number.isFinite(bodyFatPct) || bodyFatPct <= 0 || bodyFatPct > 70)) {
    throw new Error("体脂率要在 0–70% 之间；没有设备就别填，猜的数字比空着更糟");
  }

  const waistCm = input.waistCm ?? null;
  if (waistCm != null && (!Number.isFinite(waistCm) || waistCm <= 0 || waistCm > 300)) {
    throw new Error("腰围要在 0–300 cm 之间");
  }

  return {
    date: input.date,
    weightKg: input.weightKg,
    bodyFatPct,
    waistCm,
    note: input.note?.trim() ? input.note.trim() : null,
  };
}

export async function createBodyMetric(input: BodyMetricInput): Promise<BodyMetric> {
  const fields = normalizeBodyMetricInput(input);

  const metric: BodyMetric = {
    id: newId("b"),
    ...fields,
    createdAt: nowIso(),
    revision: 1,
  };

  const store = readStore();
  persistOrThrow({ ...store, bodyMetrics: { ...store.bodyMetrics, [metric.id]: metric } });
  return metric;
}

/** 改一次测量；整条覆盖，不做字段级 diff（理由同 `updateWorkout`） */
export async function updateBodyMetric(
  id: string,
  input: BodyMetricInput,
): Promise<BodyMetric | null> {
  const store = readStore();
  const existing = store.bodyMetrics[id];
  if (!existing) return null;

  const fields = normalizeBodyMetricInput(input);
  const next: BodyMetric = {
    ...existing,
    ...fields,
    revision: (existing.revision ?? 1) + 1,
  };

  persistOrThrow({ ...store, bodyMetrics: { ...store.bodyMetrics, [id]: next } });
  return next;
}

/** 撤销删除一条测量；三态语义与 `restoreWorkout` 一致 */
export async function restoreBodyMetric(
  metric: BodyMetric,
): Promise<"restored" | "conflict" | "failed"> {
  const store = readStore();
  const existing = store.bodyMetrics[metric.id];
  if (existing && bodyFingerprint(existing) !== bodyFingerprint(metric)) return "conflict";
  const outcome = persistQuietly({
    ...store,
    bodyMetrics: { ...store.bodyMetrics, [metric.id]: metric },
  });
  return outcome === "ok" ? "restored" : "failed";
}

/** 测量的内容指纹；`createdAt`/`revision` 不进指纹，理由同 `fingerprint()` */
function bodyFingerprint(metric: BodyMetric): string {
  return JSON.stringify([
    metric.id,
    metric.date,
    metric.weightKg,
    metric.waistCm ?? null,
    metric.bodyFatPct ?? null,
    metric.note ?? null,
  ]);
}

export async function deleteBodyMetric(id: string): Promise<boolean> {
  const store = readStore();
  if (!store.bodyMetrics[id]) return false;
  return persistQuietly({ ...store, bodyMetrics: removeKey(store.bodyMetrics, id) }) === "ok";
}

/* ------------------------------------------------------------------ *
 * 饮食条目（M2-2 起可写）
 * ------------------------------------------------------------------ */

/**
 * 记一条饮食。
 *
 * 校验放在这里而不是只放在表单里：表单能绕过（换了别的入口、以后加了快捷录入），
 * 而"克数 ≤ 0"和"食物不在库里"会让当天的合计算出一个假数——那种错比报错更难查。
 */
export async function createDietEntry(input: DietEntryInput): Promise<DietLogEntry> {
  if (!input.date) throw new Error("日期不能为空");
  if (!input.foodId) throw new Error("先选一种食物");
  if (!Number.isFinite(input.grams) || input.grams <= 0) throw new Error("克数必须是正数");
  if (input.grams > 5000) throw new Error("一次记 5 kg 以上，先核对一下克数");

  const food = await getFoodById(input.foodId);
  if (!food) throw new Error("这种食物不在营养库里");

  const entry: DietLogEntry = {
    id: newId("d"),
    date: input.date,
    slot: input.slot,
    foodId: input.foodId,
    grams: Math.round(input.grams),
    createdAt: nowIso(),
  };

  const store = readStore();
  persistOrThrow({ ...store, dietEntries: { ...store.dietEntries, [entry.id]: entry } });
  return entry;
}

export async function deleteDietEntry(id: string): Promise<boolean> {
  const store = readStore();
  if (!store.dietEntries[id]) return false;
  return persistQuietly({ ...store, dietEntries: removeKey(store.dietEntries, id) }) === "ok";
}

/** 撤销删除一条饮食；三态语义与 `restoreWorkout` 一致 */
export async function restoreDietEntry(
  entry: DietLogEntry,
): Promise<"restored" | "conflict" | "failed"> {
  const store = readStore();
  const existing = store.dietEntries[entry.id];
  if (existing && dietFingerprint(existing) !== dietFingerprint(entry)) return "conflict";
  const outcome = persistQuietly({ ...store, dietEntries: { ...store.dietEntries, [entry.id]: entry } });
  return outcome === "ok" ? "restored" : "failed";
}

/** 饮食条目的内容指纹；`createdAt` 不进指纹，理由同 `fingerprint()` */
function dietFingerprint(entry: DietLogEntry): string {
  return JSON.stringify([entry.id, entry.date, entry.slot, entry.foodId, entry.grams]);
}

/** 清空全部日志（含示例数据）——设置页/首次提示用 */
export async function clearJournal(): Promise<void> {
  clearStore();
  markSeeded();
}

/* ------------------------------------------------------------------ *
 * 导出 / 导入（M2-5）
 * ------------------------------------------------------------------ */

/**
 * 导入的结果：分两层——"文件解析出来的东西"和"有没有真的写进浏览器"。
 * 分开的理由：解析成功但配额满了，用户需要知道"文件没问题，是这台浏览器存不下"。
 */
export type ImportSummary =
  | {
      ok: true;
      fromVersion: number;
      counts: { workouts: number; dietEntries: number; bodyMetrics: number; routines: number };
      skipped: readonly string[];
      wrote: WriteOutcome;
    }
  | { ok: false; error: string };

/** 合并导入的结果：比替换多两个字段——加了几条 / 覆盖了几条 / 一句人话 */
export type ImportMergeSummary =
  | (Extract<ImportSummary, { ok: true }> & {
      merged: MergeCounts;
      summary: string;
    })
  | { ok: false; error: string };

/** 预览导入结果（只解析、不写库）；用于"先让用户看清要覆盖成什么"那一步 */
export type JournalImportPreview =
  | {
      ok: true;
      fromVersion: number;
      counts: { workouts: number; dietEntries: number; bodyMetrics: number; routines: number };
      skipped: readonly string[];
    }
  | { ok: false; error: string };

export async function previewJournalImport(text: string): Promise<JournalImportPreview> {
  const parsed = parseJournalFile(text);
  if (!parsed.ok) return parsed;
  return {
    ok: true,
    fromVersion: parsed.fromVersion,
    counts: parsed.counts,
    skipped: parsed.skipped,
  };
}

/** 旧格式（v1）备份还在不在、什么时候自动删（7 天窗口） */
export async function getLegacyBackupInfo(): Promise<{
  exists: boolean;
  at: string | null;
  expiresAt: string | null;
}> {
  return backupInfo();
}

/** 导出整份日志（JSON 文本，含 version 与条数） */
export async function exportJournalText(exportedAt?: string): Promise<string> {
  return serializeJournal(readStore(), exportedAt);
}

/** 导出三个 CSV 中的一个 */
export async function exportJournalCsv(kind: CsvKind): Promise<string> {
  return toCsv(kind, readStore());
}

/**
 * 导入：先解析校验，再整体替换本地日志。
 *
 * 三个刻意的动作：
 *   · **替换而不是合并**：没有账号和同步时钟时，任何"自动合并"都可能把数据搞乱；
 *   · **写成功才 markSeeded**：否则示例数据会在下次访问时被重新播回来，跟导入的数据混在一起；
 *   · 解析失败**一个字节都不写**：宁可让用户看着旧数据，也不留半份导入。
 */
export async function importJournalText(text: string): Promise<ImportSummary> {
  const parsed = parseJournalFile(text);
  if (!parsed.ok) return parsed;

  const wrote = persistQuietly(parsed.store);
  if (wrote === "ok") {
    markSeeded();
  } else {
    return {
      ok: false,
      error:
        wrote === "unavailable"
          ? "这个浏览器不让本站保存数据（无痕模式、或站点数据被禁用），导入没写进去。"
          : "浏览器本地存储满了，导入没写进去。先删掉一些旧记录或用浏览器设置清一下本站数据，再试一次。",
    };
  }

  return {
    ok: true,
    fromVersion: parsed.fromVersion,
    counts: parsed.counts,
    skipped: parsed.skipped,
    wrote,
  };
}

/**
 * 合并导入（docs/17 #14）：文件里有的按 id 并进来，本机独有的原样留着。
 *
 * 和 `importJournalText` 共用解析与持久化，唯一的区别是写之前先跟当前 store 合一把。
 * 注意「合并」不是版本合并器：本机删掉、文件里还在的那条会被带回来——
 * 这是合并的语义，界面上必须给用户看这句话（`describeMergeCounts` 也负责说清加了几条）。
 */
export async function mergeJournalText(text: string): Promise<ImportMergeSummary> {
  const parsed = parseJournalFile(text);
  if (!parsed.ok) return parsed;

  const merged = mergeJournalStores(readStore(), parsed.store);
  const wrote = persistQuietly(merged.store);
  if (wrote === "ok") {
    markSeeded();
  } else {
    return {
      ok: false,
      error:
        wrote === "unavailable"
          ? "这个浏览器不让本站保存数据（无痕模式、或站点数据被禁用），合并没写进去。"
          : "浏览器本地存储满了，合并没写进去。先删掉一些旧记录再试一次。",
    };
  }

  return {
    ok: true,
    fromVersion: parsed.fromVersion,
    counts: parsed.counts,
    skipped: parsed.skipped,
    wrote,
    merged: merged.counts,
    summary: describeMergeCounts(merged.counts),
  };
}

/* ------------------------------------------------------------------ *
 * 训练计划（M2-4）
 * ------------------------------------------------------------------ */

async function normalizeRoutineItems(
  items: RoutineInput["items"],
): Promise<readonly RoutineItem[]> {
  if (items.length === 0) throw new Error("计划里至少要有一个动作");
  if (items.length > 12) throw new Error("一份计划最多 12 个动作，多了当场也练不完");

  const seen = new Set<string>();
  const out: RoutineItem[] = [];
  for (const [i, item] of items.entries()) {
    const label = `第 ${i + 1} 个动作`;
    if (!item.exerciseId) throw new Error(`${label}没选`);
    if (seen.has(item.exerciseId)) {
      throw new Error(`${label}重复了——同一个动作在一份计划里只写一行，组数写在那一行里`);
    }
    seen.add(item.exerciseId);

    if (!Number.isFinite(item.targetSets) || item.targetSets < 1) {
      throw new Error(`${label}的目标组数要是正数`);
    }
    if (item.targetSets > 12) throw new Error(`${label}的目标组数超过 12 组了，先核对一下`);
    if (!Number.isFinite(item.targetReps) || item.targetReps < 1) {
      throw new Error(`${label}的目标次数要是正数`);
    }
    if (item.targetReps > 100) throw new Error(`${label}的目标次数超过 100 次了，先核对一下`);

    const exercise = await getExerciseById(item.exerciseId);
    if (!exercise) throw new Error(`${label}不在动作库里`);

    out.push({
      exerciseId: item.exerciseId as ExerciseId,
      targetSets: Math.round(item.targetSets),
      targetReps: Math.round(item.targetReps),
      note: item.note?.trim() ? item.note.trim() : null,
    });
  }
  return out;
}

export async function listRoutines(): Promise<readonly Routine[]> {
  const store = readStore();
  return Object.values(store.routines).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getRoutineById(id: string): Promise<Routine | null> {
  return readStore().routines[id] ?? null;
}

export async function createRoutine(input: RoutineInput): Promise<Routine> {
  const name = input.name.trim();
  if (!name) throw new Error("计划得有个名字，比如「周一 · 上肢推」");
  if (name.length > 40) throw new Error("计划名超过 40 个字了，短一点更好认");

  const items = await normalizeRoutineItems(input.items);
  const store = readStore();
  const now = nowIso();
  const routine: Routine = {
    id: newId("r"),
    name,
    note: input.note?.trim() ? input.note.trim() : null,
    items: [...items],
    createdAt: now,
    updatedAt: now,
    revision: 1,
  };
  persistOrThrow({ ...store, routines: { ...store.routines, [routine.id]: routine } });
  return routine;
}

export async function updateRoutine(id: string, input: RoutineInput): Promise<Routine | null> {
  const store = readStore();
  const existing = store.routines[id];
  if (!existing) return null;

  const name = input.name.trim();
  if (!name) throw new Error("计划得有个名字，比如「周一 · 上肢推」");
  const items = await normalizeRoutineItems(input.items);

  const next: Routine = {
    ...existing,
    name,
    note: input.note?.trim() ? input.note.trim() : null,
    items: [...items],
    updatedAt: nowIso(),
    revision: (existing.revision ?? 1) + 1,
  };
  persistOrThrow({ ...store, routines: { ...store.routines, [id]: next } });
  return next;
}

export async function deleteRoutine(id: string): Promise<boolean> {
  const store = readStore();
  if (!store.routines[id]) return false;
  const next = { ...store.routines };
  delete next[id];
  return persistQuietly({ ...store, routines: next }) === "ok";
}

/** 撤销删除：失败/冲突的处理与训练记录一致 */
export async function restoreRoutine(
  routine: Routine,
): Promise<"restored" | "conflict" | "failed"> {
  const store = readStore();
  const existing = store.routines[routine.id];
  if (existing && routineFingerprint(existing) !== routineFingerprint(routine)) {
    return "conflict";
  }
  const outcome = persistQuietly({
    ...store,
    routines: { ...store.routines, [routine.id]: routine },
  });
  return outcome === "ok" ? "restored" : "failed";
}

/** 只比内容：`updatedAt` / `revision` 不进指纹（同一毫秒内的两次保存不算冲突） */
function routineFingerprint(routine: Routine): string {
  return JSON.stringify([
    routine.id,
    routine.name,
    routine.note ?? null,
    routine.items.map((i) => [i.exerciseId, i.targetSets, i.targetReps, i.note ?? null]),
  ]);
}

/* ------------------------------------------------------------------ *
 * 派生（不落库）
 * ------------------------------------------------------------------ */

/**
 * 把计划摊平成组次草稿（开练预填用）。
 *
 * 只摊「动作 + 次数」：重量留空（`weightKg` 不在草稿里），因为计划里本来就没有重量。
 * 顺序严格按 items 与 targetSets 展开，用户改起来和练的顺序一致。
 */
export interface RoutineSetDraft {
  exerciseId: ExerciseId;
  reps: number;
}

export function routineToSetDrafts(routine: Routine): readonly RoutineSetDraft[] {
  const drafts: RoutineSetDraft[] = [];
  for (const item of routine.items) {
    for (let i = 0; i < item.targetSets; i += 1) {
      drafts.push({ exerciseId: item.exerciseId, reps: item.targetReps });
    }
  }
  return drafts;
}

export interface WorkoutTotals {  /** 动作种类数（同一个动作做多组只算一次） */
  exerciseCount: number;
  setCount: number;
  /** 总容量 = Σ 次数 × 重量；自重动作按 0 计，所以别拿它比"努力程度" */
  volumeKg: number;
  topWeightKg: number;
}

export async function summarizeWorkout(log: WorkoutLog): Promise<WorkoutTotals> {
  const exerciseIds = new Set<string>();
  let volumeKg = 0;
  let topWeightKg = 0;
  for (const s of log.sets) {
    exerciseIds.add(s.exerciseId);
    volumeKg += s.reps * s.weightKg;
    if (s.weightKg > topWeightKg) topWeightKg = s.weightKg;
  }
  return {
    exerciseCount: exerciseIds.size,
    setCount: log.sets.length,
    volumeKg: Math.round(volumeKg),
    topWeightKg,
  };
}

/** 空 store 的只读副本，SSR 首屏用它占位 */
export const EMPTY_STORE: JournalStore = EMPTY_JOURNAL_STORE;
