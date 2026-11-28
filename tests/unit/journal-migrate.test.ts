import { describe, expect, it } from "vitest";

import { EMPTY_STORE } from "@/data/repositories/journal";
import { countRecords, totalRecords, withoutDemoRecords } from "@/features/account/journal-mode";
import type { BodyMetric, DietLogEntry, JournalStore, Routine, WorkoutLog } from "@/domain";

const workout = (id: string): WorkoutLog => ({
  id,
  date: "2026-11-28",
  sessionName: "测试",
  durationMin: 60,
  note: null,
  sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60, rpe: null }],
  createdAt: "2026-11-28T10:00:00.000Z",
  updatedAt: "2026-11-28T10:00:00.000Z",
  revision: 1,
});

const store = (): JournalStore => ({
  ...EMPTY_STORE,
  workouts: { "w-1": workout("w-1"), "demo-1": workout("demo-1") },
  bodyMetrics: {
    "b-1": {
      id: "b-1",
      date: "2026-11-28",
      weightKg: 70,
      waistCm: null,
      bodyFatPct: null,
      note: null,
      createdAt: "2026-11-28T07:00:00.000Z",
      revision: 1,
    } satisfies BodyMetric,
  },
  dietEntries: {
    "d-1": {
      id: "d-1",
      date: "2026-11-28",
      slot: "lunch",
      foodId: "f-chicken-breast",
      grams: 150,
      createdAt: "2026-11-28T12:00:00.000Z",
    } satisfies DietLogEntry,
  },
  routines: {
    "r-1": {
      id: "r-1",
      name: "测试计划",
      note: null,
      items: [{ exerciseId: "x-bench-press", targetSets: 3, targetReps: 8, note: null }],
      createdAt: "2026-11-28T09:00:00.000Z",
      updatedAt: "2026-11-28T09:00:00.000Z",
      revision: 1,
    } satisfies Routine,
  },
});

describe("搬到云端之前先把演示数据剔掉（M3-4b）", () => {
  it("demo- 前缀的记录不会跟着上去", () => {
    const only = withoutDemoRecords(store());
    expect(Object.keys(only.workouts)).toEqual(["w-1"]);
  });

  it("真实记录一条不少：四类都在", () => {
    const counts = countRecords(withoutDemoRecords(store()));
    expect(counts).toEqual({ workouts: 1, dietEntries: 1, bodyMetrics: 1, routines: 1 });
    expect(totalRecords(counts)).toBe(4);
  });

  it("数的是「条」而不是「字段」：空库是 0 条", () => {
    expect(totalRecords(countRecords(EMPTY_STORE))).toBe(0);
  });

  it("不改原对象（纯函数，搬完本机那份还要留着当备份）", () => {
    const original = store();
    withoutDemoRecords(original);
    expect(Object.keys(original.workouts)).toHaveLength(2);
  });
});
