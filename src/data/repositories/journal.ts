import { getJournalAdapter } from "@/data/adapters";
import type { JournalPageOptions } from "@/data/adapters";
import { cachedQuery, invalidateQueryCache, queryKey } from "@/data/cache/query-cache";

/**
 * 日志仓储的**对外出口**（M3-1 起）。
 *
 * 历史：M0–M2 时这个文件就是实现本身（700 行，一行行验出来的）。M3-1 把它拆成两半：
 *   - 实现 → `./journal.local.ts`（逻辑一字未改）；
 *   - 出口 → 本文件，每个函数只做 `getJournalAdapter().xxx()` 的转发。
 *
 * 这样页面继续 `import { listWorkouts } from "@/data/repositories"`（**零改动**），
 * 而数据实际从哪来由 `@/data/adapters` 的工厂决定 —— 接 Supabase 时只换实现。
 *
 * M6-3 起读路径多了一层 15 秒缓存（见 `@/data/cache/query-cache`）：
 * 读走 `readCached`，写走 `writeThrough`（成功后整体失效）。
 * 缓存刻意放在**这一层**而不是适配器里：离线队列重放绕过了本文件，
 * 由 `outbox:changed` 事件单独失效，语义才不会两套。
 *
 * 纯计算不在这里：`routineToSetDrafts`、`summarizeWorkout`、`EMPTY_STORE` 仍是直接 re-export。
 */

export type {
  WorkoutSetInput,
  WorkoutInput,
  BodyMetricInput,
  DietEntryInput,
  RoutineInput,
  ImportSummary,
  ImportMergeSummary,
  JournalImportPreview,
  RoutineSetDraft,
  WorkoutTotals,
} from "./journal.local";
export type { CsvKind } from "@/data/storage/journal-transfer";
export type { JournalPageOptions } from "@/data/adapters";
export { routineToSetDrafts, summarizeWorkout, EMPTY_STORE } from "./journal.local";

/** 读：同一 key 15 秒内复用，并发只发一次。 */
function readCached<T>(scope: string, params: unknown, fn: () => Promise<T>): Promise<T> {
  return cachedQuery(queryKey(scope, params), fn);
}

/** 写：成功后清空读缓存；失败也清（宁可多读一次，不要拿旧值冒充新值）。 */
async function writeThrough<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } finally {
    invalidateQueryCache();
  }
}

// ── 播种与快照 ──────────────────────────────────────────────
export async function ensureSeeded() {
  return writeThrough(() => getJournalAdapter().ensureSeeded());
}

export async function getJournalStore() {
  return getJournalAdapter().getJournalStore();
}

// ── 训练记录 ────────────────────────────────────────────────
export async function listWorkouts() {
  return readCached("journal.workouts", undefined, () => getJournalAdapter().listWorkouts());
}

/** 分页读（M6-2）：列表页只取一页，别再整本下载。 */
export async function listWorkoutsPage(options: JournalPageOptions) {
  return readCached("journal.workouts.page", options, () =>
    getJournalAdapter().listWorkoutsPage(options),
  );
}

/** 只要日期（M6-6b）：进度页数周频/次训练用，避免整本训练（含组次）搬家。 */
export async function listWorkoutDates() {
  return readCached("journal.workoutDates", null, () => getJournalAdapter().listWorkoutDates());
}

export async function getWorkoutById(id: string) {
  return getJournalAdapter().getWorkoutById(id);
}

/** 历史版本（#13）：每次编辑前存下的旧快照，详情页只读展示。 */
export async function listWorkoutHistory(id: string) {
  return getJournalAdapter().listWorkoutHistory(id);
}

/**
 * 动作历史聚合（M6-6）：云端一次 RPC、本机一次纯函数，
 * 页面不再为了「这个动作练过几次」把全部训练拉下来。
 */
export async function listExerciseRecords(exerciseId: string, options?: { today?: string }) {
  return readCached("journal.exerciseRecords", { exerciseId, ...options }, () =>
    getJournalAdapter().listExerciseRecords(exerciseId, options),
  );
}

/** 练过的动作汇总（M6-6），进度页表格一次取完。 */
export async function listExerciseSummary(options?: { today?: string }) {
  return readCached("journal.exerciseSummary", options, () =>
    getJournalAdapter().listExerciseSummary(options),
  );
}

export async function createWorkout(input: import("./journal.local").WorkoutInput) {
  return writeThrough(() => getJournalAdapter().createWorkout(input));
}

export async function updateWorkout(
  id: string,
  input: import("./journal.local").WorkoutInput,
) {
  return writeThrough(() => getJournalAdapter().updateWorkout(id, input));
}

export async function deleteWorkout(id: string) {
  return writeThrough(() => getJournalAdapter().deleteWorkout(id));
}

export async function restoreWorkout(log: import("@/domain").WorkoutLog) {
  return writeThrough(() => getJournalAdapter().restoreWorkout(log));
}

// ── 身体指标 ────────────────────────────────────────────────
export async function listBodyMetrics() {
  return readCached("journal.bodyMetrics", undefined, () =>
    getJournalAdapter().listBodyMetrics(),
  );
}

export async function createBodyMetric(input: import("./journal.local").BodyMetricInput) {
  return writeThrough(() => getJournalAdapter().createBodyMetric(input));
}

export async function updateBodyMetric(
  id: string,
  input: import("./journal.local").BodyMetricInput,
) {
  return writeThrough(() => getJournalAdapter().updateBodyMetric(id, input));
}

export async function deleteBodyMetric(id: string) {
  return writeThrough(() => getJournalAdapter().deleteBodyMetric(id));
}

export async function restoreBodyMetric(metric: import("@/domain").BodyMetric) {
  return writeThrough(() => getJournalAdapter().restoreBodyMetric(metric));
}

// ── 饮食条目 ────────────────────────────────────────────────
export async function listDietEntries() {
  return readCached("journal.dietEntries", undefined, () =>
    getJournalAdapter().listDietEntries(),
  );
}

/** 分页读（M6-2），语义同 `listWorkoutsPage`。 */
export async function listDietEntriesPage(options: JournalPageOptions) {
  return readCached("journal.dietEntries.page", options, () =>
    getJournalAdapter().listDietEntriesPage(options),
  );
}

export async function createDietEntry(input: import("./journal.local").DietEntryInput) {
  return writeThrough(() => getJournalAdapter().createDietEntry(input));
}

export async function deleteDietEntry(id: string) {
  return writeThrough(() => getJournalAdapter().deleteDietEntry(id));
}

export async function restoreDietEntry(entry: import("@/domain").DietLogEntry) {
  return writeThrough(() => getJournalAdapter().restoreDietEntry(entry));
}

// ── 训练计划 ────────────────────────────────────────────────
export async function listRoutines() {
  return readCached("journal.routines", undefined, () => getJournalAdapter().listRoutines());
}

export async function getRoutineById(id: string) {
  return getJournalAdapter().getRoutineById(id);
}

export async function createRoutine(input: import("./journal.local").RoutineInput) {
  return writeThrough(() => getJournalAdapter().createRoutine(input));
}

export async function updateRoutine(
  id: string,
  input: import("./journal.local").RoutineInput,
) {
  return writeThrough(() => getJournalAdapter().updateRoutine(id, input));
}

export async function deleteRoutine(id: string) {
  return writeThrough(() => getJournalAdapter().deleteRoutine(id));
}

export async function restoreRoutine(routine: import("@/domain").Routine) {
  return writeThrough(() => getJournalAdapter().restoreRoutine(routine));
}

// ── 清空与搬家 ──────────────────────────────────────────────
export async function clearJournal() {
  return writeThrough(() => getJournalAdapter().clearJournal());
}

export async function previewJournalImport(text: string) {
  return getJournalAdapter().previewJournalImport(text);
}

export async function importJournalText(text: string) {
  return writeThrough(() => getJournalAdapter().importJournalText(text));
}

/** 合并导入（docs/17 #14）：只加不删，同号用文件里那份。 */
export async function mergeJournalText(text: string) {
  return writeThrough(() => getJournalAdapter().mergeJournalText(text));
}

export async function exportJournalText(exportedAt?: string) {
  return getJournalAdapter().exportJournalText(exportedAt);
}

export async function exportJournalCsv(kind: import("@/data/storage/journal-transfer").CsvKind) {
  return getJournalAdapter().exportJournalCsv(kind);
}

export async function getLegacyBackupInfo() {
  return getJournalAdapter().getLegacyBackupInfo();
}
