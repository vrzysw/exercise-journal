import type { JournalAdapter, JournalPageOptions } from "./journal-adapter";
import * as local from "@/data/repositories/journal.local";
import { buildExerciseHistory, isDemoId, listTrainedExercises } from "@/domain";

/**
 * 本地分页：`list*` 已经按日期倒序排好，这里只做 `since` 过滤 + 切片。
 * 语义必须和远程实现一致（含 since 的边界：当天算「在窗口内」）。
 */
function pageSlice<T extends { date: string }>(
  all: readonly T[],
  options: JournalPageOptions,
): readonly T[] {
  const from = Math.max(0, options.offset ?? 0);
  const to = from + Math.max(0, options.limit);
  return all.filter((item) => !options.since || item.date >= options.since).slice(from, to);
}

/**
 * 本地（localStorage）实现：M3-1 新建，M3-2 接 Supabase 之前它就是唯一实现。
 *
 * 这一层刻意**只做转发**，不写任何逻辑：
 * 逻辑还在 `journal.local.ts` 里（那 700 行是 M0–M2 一行行验过的），
 * 适配器只负责把「函数」变成「对象上的方法」，好让工厂能有第二种实现。
 */
export const localJournalAdapter: JournalAdapter = {
  ensureSeeded: () => local.ensureSeeded(),
  getJournalStore: () => local.getJournalStore(),
  // 本机数据本来就在内存里，「轻量清单」只是挑字段，不省什么；但契约要一致
  listJournalLabels: async () => {
    const store = await local.getJournalStore();
    return {
      workouts: Object.values(store.workouts).map((w) => ({
        id: w.id,
        date: w.date,
        sessionName: w.sessionName,
      })),
      dietEntries: Object.values(store.dietEntries).map((e) => ({ id: e.id, date: e.date })),
      bodyMetrics: Object.values(store.bodyMetrics).map((m) => ({ id: m.id, date: m.date })),
      routines: Object.values(store.routines).map((r) => ({ id: r.id, name: r.name })),
    };
  },
  listWorkouts: () => local.listWorkouts(),
  listWorkoutsPage: async (options) => pageSlice(await local.listWorkouts(), options),
  // M6-6b：进度页只要日期，不把整本（含组次）拉到内存里。
  listWorkoutDates: async () =>
    (await local.listWorkouts()).map((log) => ({ date: log.date, demo: isDemoId(log.id) })),
  // #13：本机没有历史表；详情页对空数组直接不渲染这一节。
  listWorkoutHistory: async () => [],
  // M6-6：本机没有数据库聚合，走同一份纯函数口径（见 domain/progress.ts）。
  listExerciseRecords: async (exerciseId, options) =>
    buildExerciseHistory(await local.listWorkouts(), exerciseId, options),
  listExerciseSummary: async (options) =>
    listTrainedExercises(await local.listWorkouts(), options),
  getWorkoutById: (id) => local.getWorkoutById(id),
  createWorkout: (input) => local.createWorkout(input),
  updateWorkout: (id, input) => local.updateWorkout(id, input),
  deleteWorkout: (id) => local.deleteWorkout(id),
  restoreWorkout: (log) => local.restoreWorkout(log),

  listBodyMetrics: () => local.listBodyMetrics(),
  createBodyMetric: (input) => local.createBodyMetric(input),
  updateBodyMetric: (id, input) => local.updateBodyMetric(id, input),
  deleteBodyMetric: (id) => local.deleteBodyMetric(id),
  restoreBodyMetric: (metric) => local.restoreBodyMetric(metric),

  listDietEntries: () => local.listDietEntries(),
  listDietEntriesPage: async (options) => pageSlice(await local.listDietEntries(), options),
  createDietEntry: (input) => local.createDietEntry(input),
  deleteDietEntry: (id) => local.deleteDietEntry(id),
  restoreDietEntry: (entry) => local.restoreDietEntry(entry),

  listRoutines: () => local.listRoutines(),
  getRoutineById: (id) => local.getRoutineById(id),
  createRoutine: (input) => local.createRoutine(input),
  updateRoutine: (id, input) => local.updateRoutine(id, input),
  deleteRoutine: (id) => local.deleteRoutine(id),
  restoreRoutine: (routine) => local.restoreRoutine(routine),

  clearJournal: () => local.clearJournal(),
  previewJournalImport: (text) => local.previewJournalImport(text),
  mergeJournalText: (text) => local.mergeJournalText(text),
  importJournalText: (text) => local.importJournalText(text),
  exportJournalText: (exportedAt) => local.exportJournalText(exportedAt),
  exportJournalCsv: (kind) => local.exportJournalCsv(kind),
  getLegacyBackupInfo: () => local.getLegacyBackupInfo(),
};
