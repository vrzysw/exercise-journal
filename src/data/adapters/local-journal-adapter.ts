import type { JournalAdapter } from "./journal-adapter";
import * as local from "@/data/repositories/journal.local";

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
