import type { JournalAdapter } from "./journal-adapter";

/**
 * 远程适配器（M3-2 骨架，M3-3 接线）。
 *
 * 现在**故意不实现**：
 * - 一旦在这里写「看起来能跑」的半成品，页面切过去就会出现「读得到但存不上」的假成功；
 * - 真实实现要等 supabase-js 装上（M3-3），并且要先跑通 `supabase/migrations/0001_init.sql`；
 * - 每个方法都会抛出同一条明确的话，而不是返回空数组——空数组会让人以为「数据丢了」。
 *
 * 假实现最坏的结果不是报错，是**安静地少了几条记录**。所以这里一律抛。
 *
 * 表映射（M3-3 实现时照这个走，字段是 snake_case、实体是 camelCase）：
 *   workouts        ← WorkoutLog（sets 拆到 workout_sets，按 position 保序）
 *   body_metrics    ← BodyMetric
 *   diet_entries    ← DietLogEntry
 *   routines        ← Routine（items 拆到 routine_items）
 *   profiles        ← 账号展示名，与日志无关
 */

/** 尚未接线时统一的报错文案；测试与界面都按这句话识别 */
export const REMOTE_NOT_WIRED_MESSAGE = "远程适配器还没接线（M3-3）";

function notWired(method: string): never {
  throw new Error(`${REMOTE_NOT_WIRED_MESSAGE}：${method} 需要先接上 supabase-js 并跑完迁移。`);
}

export const remoteJournalAdapter: JournalAdapter = {
  ensureSeeded: async () => notWired("ensureSeeded"),
  getJournalStore: async () => notWired("getJournalStore"),

  listWorkouts: async () => notWired("listWorkouts"),
  getWorkoutById: async () => notWired("getWorkoutById"),
  createWorkout: async () => notWired("createWorkout"),
  updateWorkout: async () => notWired("updateWorkout"),
  deleteWorkout: async () => notWired("deleteWorkout"),
  restoreWorkout: async () => notWired("restoreWorkout"),

  listBodyMetrics: async () => notWired("listBodyMetrics"),
  createBodyMetric: async () => notWired("createBodyMetric"),
  updateBodyMetric: async () => notWired("updateBodyMetric"),
  deleteBodyMetric: async () => notWired("deleteBodyMetric"),
  restoreBodyMetric: async () => notWired("restoreBodyMetric"),

  listDietEntries: async () => notWired("listDietEntries"),
  createDietEntry: async () => notWired("createDietEntry"),
  deleteDietEntry: async () => notWired("deleteDietEntry"),
  restoreDietEntry: async () => notWired("restoreDietEntry"),

  listRoutines: async () => notWired("listRoutines"),
  getRoutineById: async () => notWired("getRoutineById"),
  createRoutine: async () => notWired("createRoutine"),
  updateRoutine: async () => notWired("updateRoutine"),
  deleteRoutine: async () => notWired("deleteRoutine"),
  restoreRoutine: async () => notWired("restoreRoutine"),

  clearJournal: async () => notWired("clearJournal"),
  previewJournalImport: async () => notWired("previewJournalImport"),
  importJournalText: async () => notWired("importJournalText"),
  exportJournalText: async () => notWired("exportJournalText"),
  exportJournalCsv: async () => notWired("exportJournalCsv"),
  getLegacyBackupInfo: async () => notWired("getLegacyBackupInfo"),
};
