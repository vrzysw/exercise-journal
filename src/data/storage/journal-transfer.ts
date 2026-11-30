import {
  JOURNAL_STORE_VERSION,
  type BodyMetric,
  type DietLogEntry,
  type JournalStore,
  type LogId,
  type MealSlot,
  type Routine,
  type RoutineItem,
  type WorkoutLog,
  type WorkoutSet,
} from "@/domain";

/**
 * 日志的导出 / 导入（M2-5）。
 *
 * 这个文件是**纯函数**：不碰 localStorage、不碰 DOM。
 * 理由：导出/导入最容易出事的地方是"解析别人给的文件"，
 * 而这部分必须是可单测的——放在组件里就只能靠手点。
 *
 * 两条产品纪律：
 *   1. 导入是**替换**整份日志，不是合并。合并需要"同 id 谁赢"的策略，
 *      在没有账号、没有同步时钟的本地版本里，任何自动决策都可能把用户的数据搞乱。
 *   2. 坏文件要**说清楚坏在哪**，不许白屏、不许静默半导入。
 *      能跳过的是"某一条缺字段"（跳过并报告条数），不能跳过的是"这不是本站在的备份"。
 */

export const EXPORT_FORMAT = "exercise.journal";

/** 导出文件的形状（人可以直接看：改坏了手改回来也不难） */
export interface JournalExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  counts: {
    workouts: number;
    dietEntries: number;
    bodyMetrics: number;
    routines: number;
  };
  store: JournalStore;
}

export interface ImportCounts {
  workouts: number;
  dietEntries: number;
  bodyMetrics: number;
  routines: number;
}

export type ImportResult =
  | {
      ok: true;
      store: JournalStore;
      /** 文件里的版本号（v1 的老备份也能进，会自动收紧成当前形状） */
      fromVersion: number;
      counts: ImportCounts;
      /** 被跳过的条目说明，例如「训练记录 2 条（缺 sets）」；空数组表示一条没丢 */
      skipped: readonly string[];
    }
  | { ok: false; error: string };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const MEAL_SLOTS: readonly MealSlot[] = [
  "breakfast",
  "lunch",
  "dinner",
  "snack",
  "pre-workout",
  "post-workout",
];

type Parsed<T> = { ok: true; value: T } | { ok: false; reason: string };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** 可选数字：缺省/null 都当"没填"，填了就必须是有限数 */
const optionalNum = (v: unknown): number | null => (v == null ? null : num(v));

function revisionOf(v: unknown): number {
  const n = num(v);
  return n != null && n >= 1 ? Math.round(n) : 1;
}

function parseSet(raw: unknown): Parsed<WorkoutSet> {
  if (!isObject(raw)) return { ok: false, reason: "组次不是对象" };
  const exerciseId = text(raw.exerciseId);
  const reps = num(raw.reps);
  const weightKg = num(raw.weightKg);
  if (!exerciseId) return { ok: false, reason: "组次缺 exerciseId" };
  if (reps == null || reps < 0) return { ok: false, reason: "组次缺 reps" };
  if (weightKg == null || weightKg < 0) return { ok: false, reason: "组次缺 weightKg" };
  const rpe = optionalNum(raw.rpe);
  return { ok: true, value: { exerciseId, reps, weightKg, ...(rpe == null ? {} : { rpe }) } };
}

function parseWorkout(raw: unknown): Parsed<WorkoutLog> {
  if (!isObject(raw)) return { ok: false, reason: "不是对象" };
  const id = text(raw.id);
  const date = text(raw.date);
  const sessionName = text(raw.sessionName);
  const durationMin = num(raw.durationMin);
  const createdAt = text(raw.createdAt);
  const updatedAt = text(raw.updatedAt);
  if (!id) return { ok: false, reason: "缺 id" };
  if (!date || !ISO_DAY.test(date)) return { ok: false, reason: "date 不是 YYYY-MM-DD" };
  if (!sessionName) return { ok: false, reason: "缺 sessionName" };
  // `null` = 「这次没填时长」，是**合法**状态（M4 起界面把它归一成 null 而不是 0）。
  // 以前这里写的是 `durationMin == null` 就判失败 → 导出再导回时，
  // 所有「没填时长」的训练都会被当成坏数据丢掉（迁移也只走这条解析）。
  if (durationMin != null && durationMin < 0) return { ok: false, reason: "durationMin 不能为负" };
  if (!Array.isArray(raw.sets)) return { ok: false, reason: "缺 sets" };
  if (!createdAt || !updatedAt) return { ok: false, reason: "缺时间戳" };

  const sets: WorkoutSet[] = [];
  for (const item of raw.sets) {
    const parsed = parseSet(item);
    if (!parsed.ok) return { ok: false, reason: parsed.reason };
    sets.push(parsed.value);
  }
  return {
    ok: true,
    value: {
      id: id as LogId,
      date,
      sessionName,
      durationMin,
      note: text(raw.note),
      sets,
      createdAt,
      updatedAt,
      revision: revisionOf(raw.revision),
    },
  };
}

function parseBodyMetric(raw: unknown): Parsed<BodyMetric> {
  if (!isObject(raw)) return { ok: false, reason: "不是对象" };
  const id = text(raw.id);
  const date = text(raw.date);
  const weightKg = optionalNum(raw.weightKg);
  const waistCm = optionalNum(raw.waistCm);
  const bodyFatPct = optionalNum(raw.bodyFatPct);
  const createdAt = text(raw.createdAt);
  if (!id) return { ok: false, reason: "缺 id" };
  if (!date || !ISO_DAY.test(date)) return { ok: false, reason: "date 不是 YYYY-MM-DD" };
  if (weightKg == null && waistCm == null && bodyFatPct == null) {
    return { ok: false, reason: "体重/腰围/体脂三个值全空" };
  }
  if (!createdAt) return { ok: false, reason: "缺 createdAt" };
  return {
    ok: true,
    value: {
      id: id as LogId,
      date,
      weightKg,
      waistCm,
      bodyFatPct,
      note: text(raw.note),
      createdAt,
      revision: revisionOf(raw.revision),
    },
  };
}

function parseDietEntry(raw: unknown): Parsed<DietLogEntry> {
  if (!isObject(raw)) return { ok: false, reason: "不是对象" };
  const id = text(raw.id);
  const date = text(raw.date);
  const slot = text(raw.slot);
  const foodId = text(raw.foodId);
  const grams = num(raw.grams);
  const createdAt = text(raw.createdAt);
  if (!id) return { ok: false, reason: "缺 id" };
  if (!date || !ISO_DAY.test(date)) return { ok: false, reason: "date 不是 YYYY-MM-DD" };
  if (!slot || !MEAL_SLOTS.includes(slot as MealSlot)) return { ok: false, reason: "slot 不认识" };
  if (!foodId) return { ok: false, reason: "缺 foodId" };
  if (grams == null || grams <= 0) return { ok: false, reason: "缺 grams" };
  if (!createdAt) return { ok: false, reason: "缺 createdAt" };
  return {
    ok: true,
    value: { id: id as LogId, date, slot: slot as MealSlot, foodId, grams, createdAt },
  };
}

function parseRoutineItem(raw: unknown): Parsed<RoutineItem> {
  if (!isObject(raw)) return { ok: false, reason: "计划条目不是对象" };
  const exerciseId = text(raw.exerciseId);
  const targetSets = num(raw.targetSets);
  const targetReps = num(raw.targetReps);
  if (!exerciseId) return { ok: false, reason: "计划条目缺 exerciseId" };
  if (targetSets == null || targetSets < 1) return { ok: false, reason: "计划条目缺 targetSets" };
  if (targetReps == null || targetReps < 1) return { ok: false, reason: "计划条目缺 targetReps" };
  return {
    ok: true,
    value: {
      exerciseId,
      targetSets: Math.round(targetSets),
      targetReps: Math.round(targetReps),
      note: text(raw.note),
    },
  };
}

function parseRoutine(raw: unknown): Parsed<Routine> {
  if (!isObject(raw)) return { ok: false, reason: "不是对象" };
  const id = text(raw.id);
  const name = text(raw.name);
  const createdAt = text(raw.createdAt);
  const updatedAt = text(raw.updatedAt);
  if (!id) return { ok: false, reason: "缺 id" };
  if (!name) return { ok: false, reason: "缺 name" };
  if (!createdAt || !updatedAt) return { ok: false, reason: "缺时间戳" };
  if (!Array.isArray(raw.items) || raw.items.length === 0) return { ok: false, reason: "缺 items" };

  const items: RoutineItem[] = [];
  for (const item of raw.items) {
    const parsed = parseRoutineItem(item);
    if (!parsed.ok) return { ok: false, reason: parsed.reason };
    items.push(parsed.value);
  }
  return {
    ok: true,
    value: {
      id: id as LogId,
      name,
      note: text(raw.note),
      items,
      createdAt,
      updatedAt,
      revision: revisionOf(raw.revision),
    },
  };
}

/**
 * 把一个 Record<id, entity> 逐条收紧。
 * 坏的那条跳过并记账（`<标签> N 条（原因）`），好的照进——
 * "一条坏数据毁掉整次导入"比"少一条并告诉你少了哪条"更让人难受。
 */
function takeAll<T extends { id: string }>(
  raw: unknown,
  label: string,
  parse: (v: unknown) => Parsed<T>,
): { items: T[]; skipped: string[] } {
  if (raw == null) return { items: [], skipped: [] };
  if (!isObject(raw)) return { items: [], skipped: [`${label}整栏格式不对，已忽略`] };

  const items: T[] = [];
  const reasons = new Map<string, number>();
  for (const value of Object.values(raw)) {
    const parsed = parse(value);
    if (parsed.ok) {
      items.push(parsed.value);
    } else {
      reasons.set(parsed.reason, (reasons.get(parsed.reason) ?? 0) + 1);
    }
  }
  const skipped = [...reasons.entries()].map(([reason, n]) => `${label} ${n} 条（${reason}）`);
  return { items, skipped };
}

const toRecord = <T extends { id: string }>(items: readonly T[]): Record<string, T> =>
  Object.fromEntries(items.map((item) => [item.id, item]));

/** 导出：稳定的键顺序、2 空格缩进，方便人肉 diff 与手改 */
export function serializeJournal(store: JournalStore, exportedAt = new Date().toISOString()): string {
  const file: JournalExportFile = {
    format: EXPORT_FORMAT,
    version: JOURNAL_STORE_VERSION,
    exportedAt,
    counts: {
      workouts: Object.keys(store.workouts).length,
      dietEntries: Object.keys(store.dietEntries).length,
      bodyMetrics: Object.keys(store.bodyMetrics).length,
      routines: Object.keys(store.routines).length,
    },
    store,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** 导入：校验格式与版本，逐条收紧，返回可直接写库的 store */
export function parseJournalFile(input: string): ImportResult {  let raw: unknown;
  try {
    raw = JSON.parse(input);
  } catch {
    return { ok: false, error: "这不是一个合法的 JSON 文件（解析失败）。确认选的是导出的 .json，而不是截图或网页。" };
  }
  if (!isObject(raw)) return { ok: false, error: "文件内容不是一个对象，不像是本站导出的备份。" };

  const format = raw.format;
  // 兼容"只给了 store 那一层"的文件：没有 format 但有 workouts 之类的键时，按老备份处理
  const payload = format === undefined && isObject(raw.store) === false ? raw : raw.store;
  const marker = format ?? EXPORT_FORMAT;
  if (marker !== EXPORT_FORMAT) {
    return { ok: false, error: `这个文件的 format 是「${String(marker)}」，不是「${EXPORT_FORMAT}」——不是本站导出的备份。` };
  }
  if (!isObject(payload)) return { ok: false, error: "文件里找不到日志数据（store 字段缺失或不是对象）。" };

  const fileVersion = typeof raw.version === "number" ? raw.version : 1;
  if (fileVersion > JOURNAL_STORE_VERSION) {
    return {
      ok: false,
      error: `这个备份来自更新的版本（v${fileVersion}），本版只认到 v${JOURNAL_STORE_VERSION}。请先升级再导入，否则会丢字段。`,
    };
  }

  const workouts = takeAll(payload.workouts, "训练记录", parseWorkout);
  const dietEntries = takeAll(payload.dietEntries, "饮食条目", parseDietEntry);
  const bodyMetrics = takeAll(payload.bodyMetrics, "身体指标", parseBodyMetric);
  // v1 的备份里没有 routines 这一栏：读成空，不算"跳过"
  const routines = takeAll(payload.routines, "训练计划", parseRoutine);

  const store: JournalStore = {
    version: JOURNAL_STORE_VERSION,
    workouts: toRecord(workouts.items) as Record<LogId, WorkoutLog>,
    dietEntries: toRecord(dietEntries.items) as Record<LogId, DietLogEntry>,
    bodyMetrics: toRecord(bodyMetrics.items) as Record<LogId, BodyMetric>,
    routines: toRecord(routines.items) as Record<LogId, Routine>,
  };

  return {
    ok: true,
    store,
    fromVersion: fileVersion,
    counts: {
      workouts: workouts.items.length,
      dietEntries: dietEntries.items.length,
      bodyMetrics: bodyMetrics.items.length,
      routines: routines.items.length,
    },
    skipped: [...workouts.skipped, ...dietEntries.skipped, ...bodyMetrics.skipped, ...routines.skipped],
  };
}

/** 三个 CSV 的列定义（顺序即输出顺序，改动等于改对外格式） */
export type CsvKind = "workouts" | "sets" | "body";

/**
 * 导 CSV：给 Excel / 表格软件看的那一份。
 * 三件小事决定它会不会在 Excel 里变成乱码——
 *   · 前置 UTF-8 BOM（`\uFEFF`），否则中文按 ANSI 打开是乱码；
 *   · 换行用 CRLF，老 Excel 更认；
 *   · 字段里的 `"` 双写、含逗号/换行的整格加引号（RFC 4180）。
 */
export function toCsv(kind: CsvKind, store: JournalStore): string {
  const rows: string[][] = [];

  if (kind === "workouts") {
    rows.push(["id", "date", "sessionName", "durationMin", "setCount", "volumeKg", "note", "createdAt", "updatedAt", "revision"]);
    for (const log of sortedWorkouts(store)) {
      const volume = log.sets.reduce((sum, s) => sum + s.reps * s.weightKg, 0);
      rows.push([
        log.id,
        log.date,
        log.sessionName,
        String(log.durationMin),
        String(log.sets.length),
        String(Math.round(volume)),
        log.note ?? "",
        log.createdAt,
        log.updatedAt,
        String(log.revision),
      ]);
    }
  } else if (kind === "sets") {
    rows.push(["workoutId", "date", "sessionName", "setIndex", "exerciseId", "reps", "weightKg", "rpe"]);
    for (const log of sortedWorkouts(store)) {
      log.sets.forEach((set, i) => {
        rows.push([
          log.id,
          log.date,
          log.sessionName,
          String(i + 1),
          set.exerciseId,
          String(set.reps),
          String(set.weightKg),
          set.rpe == null ? "" : String(set.rpe),
        ]);
      });
    }
  } else {
    rows.push(["id", "date", "weightKg", "waistCm", "bodyFatPct", "note", "createdAt", "revision"]);
    const metrics = Object.values(store.bodyMetrics).sort(
      (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    );
    for (const m of metrics) {
      rows.push([
        m.id,
        m.date,
        m.weightKg == null ? "" : String(m.weightKg),
        m.waistCm == null ? "" : String(m.waistCm),
        m.bodyFatPct == null ? "" : String(m.bodyFatPct),
        m.note ?? "",
        m.createdAt,
        String(m.revision),
      ]);
    }
  }

  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

function sortedWorkouts(store: JournalStore): WorkoutLog[] {
  return Object.values(store.workouts).sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/* ------------------------------------------------------------------ *
 * 合并（docs/17 #14）
 * ------------------------------------------------------------------ */

export interface MergeCounts {
  /** 之前没有、这次加进来的 */
  added: ImportCounts;
  /** 之前就有、被文件里那份替换掉的 */
  replaced: ImportCounts;
}

export interface MergeResult {
  store: JournalStore;
  counts: MergeCounts;
}

const emptyCounts = (): ImportCounts => ({ workouts: 0, dietEntries: 0, bodyMetrics: 0, routines: 0 });

function mergeRecord<T>(
  existing: Record<string, T>,
  incoming: Record<string, T>,
  bump: (key: keyof ImportCounts, kind: "added" | "replaced") => void,
  key: keyof ImportCounts,
): Record<string, T> {
  const next: Record<string, T> = { ...existing };
  for (const [id, value] of Object.entries(incoming)) {
    if (id in existing) bump(key, "replaced");
    else bump(key, "added");
    // 同 id 一律用**文件里那份**：用户点了「合并」，期待的是"把我导出的东西拿回来"，
    // 而不是"保留我那台机器上的旧版本"。
    next[id] = value;
  }
  return next;
}

/**
 * 合并两份日志：**同 id 用文件里那份，其余原样保留**。
 *
 * 与「替换」的区别只有一句话：替换会丢掉本机独有的记录，合并不会。
 * 但两者都**不是版本合并器**：没有删除墓碑、没有字段级 diff，
 * 所以「本机删了、文件里还有」这种情况，合并会把删掉的那条带回来——
 * 这是"合并"这个动作本身的语义，界面上必须写清楚（见 DataTransferPanel 的文案）。
 *
 * 为什么放在纯函数层：合并最容易错的是"哪个算新增、哪个算覆盖"，
 * 这两个计数要显示给用户看（「加进来 3 条、替换 2 条」），不能靠组件自己猜。
 */
export function mergeJournalStores(existing: JournalStore, incoming: JournalStore): MergeResult {
  const counts: MergeCounts = { added: emptyCounts(), replaced: emptyCounts() };
  const bump = (key: keyof ImportCounts, kind: "added" | "replaced") => {
    counts[kind][key] += 1;
  };

  return {
    store: {
      version: JOURNAL_STORE_VERSION,
      workouts: mergeRecord(existing.workouts, incoming.workouts, bump, "workouts"),
      dietEntries: mergeRecord(existing.dietEntries, incoming.dietEntries, bump, "dietEntries"),
      bodyMetrics: mergeRecord(existing.bodyMetrics, incoming.bodyMetrics, bump, "bodyMetrics"),
      routines: mergeRecord(existing.routines, incoming.routines, bump, "routines"),
    },
    counts,
  };
}

/** 合并结果的一句话说明（界面与测试共用，避免两处各写一遍措辞） */
export function describeMergeCounts(counts: MergeCounts): string {
  const total = (c: ImportCounts) =>
    c.workouts + c.dietEntries + c.bodyMetrics + c.routines;
  const added = total(counts.added);
  const replaced = total(counts.replaced);
  if (added === 0 && replaced === 0) return "文件里没有能合进来的记录。";
  const parts: string[] = [];
  if (added > 0) parts.push(`加进来 ${added} 条`);
  if (replaced > 0) parts.push(`替换了同号的 ${replaced} 条`);
  return `${parts.join("，")}。`;
}
