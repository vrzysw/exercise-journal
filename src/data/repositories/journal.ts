import { getJournalAdapter } from "@/data/adapters";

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
export { routineToSetDrafts, summarizeWorkout, EMPTY_STORE } from "./journal.local";

// ── 播种与快照 ──────────────────────────────────────────────
export async function ensureSeeded() {
  return getJournalAdapter().ensureSeeded();
}

export async function getJournalStore() {
  return getJournalAdapter().getJournalStore();
}

// ── 训练记录 ────────────────────────────────────────────────
export async function listWorkouts() {
  return getJournalAdapter().listWorkouts();
}

export async function getWorkoutById(id: string) {
  return getJournalAdapter().getWorkoutById(id);
}

export async function createWorkout(input: import("./journal.local").WorkoutInput) {
  return getJournalAdapter().createWorkout(input);
}

export async function updateWorkout(
  id: string,
  input: import("./journal.local").WorkoutInput,
) {
  return getJournalAdapter().updateWorkout(id, input);
}

export async function deleteWorkout(id: string) {
  return getJournalAdapter().deleteWorkout(id);
}

export async function restoreWorkout(log: import("@/domain").WorkoutLog) {
  return getJournalAdapter().restoreWorkout(log);
}

// ── 身体指标 ────────────────────────────────────────────────
export async function listBodyMetrics() {
  return getJournalAdapter().listBodyMetrics();
}

export async function createBodyMetric(input: import("./journal.local").BodyMetricInput) {
  return getJournalAdapter().createBodyMetric(input);
}

export async function updateBodyMetric(
  id: string,
  input: import("./journal.local").BodyMetricInput,
) {
  return getJournalAdapter().updateBodyMetric(id, input);
}

export async function deleteBodyMetric(id: string) {
  return getJournalAdapter().deleteBodyMetric(id);
}

export async function restoreBodyMetric(metric: import("@/domain").BodyMetric) {
  return getJournalAdapter().restoreBodyMetric(metric);
}

// ── 饮食条目 ────────────────────────────────────────────────
export async function listDietEntries() {
  return getJournalAdapter().listDietEntries();
}

export async function createDietEntry(input: import("./journal.local").DietEntryInput) {
  return getJournalAdapter().createDietEntry(input);
}

export async function deleteDietEntry(id: string) {
  return getJournalAdapter().deleteDietEntry(id);
}

export async function restoreDietEntry(entry: import("@/domain").DietLogEntry) {
  return getJournalAdapter().restoreDietEntry(entry);
}

// ── 训练计划 ────────────────────────────────────────────────
export async function listRoutines() {
  return getJournalAdapter().listRoutines();
}

export async function getRoutineById(id: string) {
  return getJournalAdapter().getRoutineById(id);
}

export async function createRoutine(input: import("./journal.local").RoutineInput) {
  return getJournalAdapter().createRoutine(input);
}

export async function updateRoutine(
  id: string,
  input: import("./journal.local").RoutineInput,
) {
  return getJournalAdapter().updateRoutine(id, input);
}

export async function deleteRoutine(id: string) {
  return getJournalAdapter().deleteRoutine(id);
}

export async function restoreRoutine(routine: import("@/domain").Routine) {
  return getJournalAdapter().restoreRoutine(routine);
}

// ── 清空与搬家 ──────────────────────────────────────────────
export async function clearJournal() {
  return getJournalAdapter().clearJournal();
}

export async function previewJournalImport(text: string) {
  return getJournalAdapter().previewJournalImport(text);
}

export async function importJournalText(text: string) {
  return getJournalAdapter().importJournalText(text);
}

/** 合并导入（docs/17 #14）：只加不删，同号用文件里那份。 */
export async function mergeJournalText(text: string) {
  return getJournalAdapter().mergeJournalText(text);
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
