import type { BodyMetric, DietLogEntry, JournalStore, WorkoutLog } from "@/domain";

/**
 * 示例日志 —— 只用来证明"写入 → 持久化 → 列表 → 详情"这条链是通的。
 *
 * 三条纪律：
 *   1. 全部带 `demo: true` 痕迹（id 前缀 `demo-`），一眼能认出来不是用户自己记的；
 *   2. 页面顶部常驻「示例数据」提示，并提供一键清空；
 *   3. **不塞真实姓名/真实体重**这类会被误当真的信息，数值只是占位。
 *
 * 动作 id 必须存在于 mock/exercises，否则详情页会显示不存在的动作。
 * check-data 查不到这里，所以这份种子由 `src/data/repositories/journal.ts`
 * 的 `ensureSeeded()` 在写入前做一次存在性过滤。
 */

const workouts: WorkoutLog[] = [
  {
    id: "demo-workout-1",
    date: "2026-11-21",
    sessionName: "下肢 · 蹲",
    sets: [
      { exerciseId: "x-back-squat", reps: 5, weightKg: 80, rpe: 7 },
      { exerciseId: "x-back-squat", reps: 5, weightKg: 85, rpe: 8 },
      { exerciseId: "x-back-squat", reps: 5, weightKg: 85, rpe: 9 },
      { exerciseId: "x-romanian-deadlift", reps: 8, weightKg: 70, rpe: 7 },
      { exerciseId: "x-romanian-deadlift", reps: 8, weightKg: 70, rpe: 8 },
      { exerciseId: "x-leg-press", reps: 12, weightKg: 120, rpe: 8 },
      { exerciseId: "x-standing-calf-raise", reps: 15, weightKg: 40, rpe: 8 },
    ],
    durationMin: 62,
    note: "第三组深蹲开始出现膝盖内扣，下次降到 82.5 kg 先把动作站稳。",
    createdAt: "2026-11-21T12:40:00+08:00",
    updatedAt: "2026-11-21T13:45:00+08:00",
    revision: 1,
  },
  {
    id: "demo-workout-2",
    date: "2026-11-19",
    sessionName: "上肢 · 推",
    sets: [
      { exerciseId: "x-bench-press", reps: 5, weightKg: 60, rpe: 7 },
      { exerciseId: "x-bench-press", reps: 5, weightKg: 62.5, rpe: 8 },
      { exerciseId: "x-bench-press", reps: 4, weightKg: 65, rpe: 9.5 },
      { exerciseId: "x-overhead-press", reps: 8, weightKg: 32.5, rpe: 8 },
      { exerciseId: "x-cable-fly", reps: 12, weightKg: 15, rpe: 8 },
      { exerciseId: "x-triceps-pushdown", reps: 12, weightKg: 20, rpe: 8 },
    ],
    durationMin: 48,
    note: null,
    createdAt: "2026-11-19T20:05:00+08:00",
    updatedAt: "2026-11-19T20:55:00+08:00",
    revision: 1,
  },
  {
    id: "demo-workout-3",
    date: "2026-11-17",
    sessionName: "上肢 · 拉",
    sets: [
      { exerciseId: "x-pull-up", reps: 6, weightKg: 0, rpe: 9 },
      { exerciseId: "x-pull-up", reps: 5, weightKg: 0, rpe: 9.5 },
      { exerciseId: "x-barbell-row", reps: 8, weightKg: 50, rpe: 8 },
      { exerciseId: "x-lat-pulldown", reps: 10, weightKg: 45, rpe: 8 },
      { exerciseId: "x-face-pull", reps: 15, weightKg: 12.5, rpe: 7 },
      { exerciseId: "x-hammer-curl", reps: 12, weightKg: 12, rpe: 8 },
    ],
    durationMin: 55,
    note: "引体还是做不满 8 次，先用弹力带辅助。",
    createdAt: "2026-11-17T19:30:00+08:00",
    updatedAt: "2026-11-17T20:25:00+08:00",
    revision: 1,
  },
];

const bodyMetrics: BodyMetric[] = [
  {
    id: "demo-body-1",
    date: "2026-11-10",
    weightKg: 78.4,
    bodyFatPct: null,
    waistCm: 84,
    note: null,
    createdAt: "2026-11-10T07:20:00+08:00",
    revision: 1,
  },
  {
    id: "demo-body-2",
    date: "2026-11-17",
    weightKg: 78.1,
    bodyFatPct: null,
    waistCm: 83.5,
    note: "晨起空腹称重",
    createdAt: "2026-11-17T07:15:00+08:00",
    revision: 1,
  },
  {
    id: "demo-body-3",
    date: "2026-11-24",
    weightKg: 77.9,
    bodyFatPct: null,
    waistCm: 83,
    note: "腰围同一位置、呼气末测量",
    createdAt: "2026-11-24T07:10:00+08:00",
    revision: 1,
  },
];

const dietEntries: DietLogEntry[] = [
  {
    id: "demo-diet-1",
    date: "2026-11-24",
    slot: "breakfast",
    foodId: "f-oats",
    grams: 60,
    createdAt: "2026-11-24T07:40:00+08:00",
  },
  {
    id: "demo-diet-2",
    date: "2026-11-24",
    slot: "breakfast",
    foodId: "f-whole-egg",
    grams: 100,
    createdAt: "2026-11-24T07:41:00+08:00",
  },
  {
    id: "demo-diet-3",
    date: "2026-11-24",
    slot: "lunch",
    foodId: "f-chicken-breast",
    grams: 150,
    createdAt: "2026-11-24T12:30:00+08:00",
  },
];

export const JOURNAL_SEED: JournalStore = {
  version: 1,
  workouts: Object.fromEntries(workouts.map((w) => [w.id, w])),
  bodyMetrics: Object.fromEntries(bodyMetrics.map((b) => [b.id, b])),
  dietEntries: Object.fromEntries(dietEntries.map((d) => [d.id, d])),
  // M2-4 起 store 里有 routines；示例数据不带计划——「我的计划」应该是用户自己写的
  routines: {},
};

/** 种子 id 前缀由 domain 定义（DEMO_ID_PREFIX / isDemoId），这里只负责用它生成 id */
