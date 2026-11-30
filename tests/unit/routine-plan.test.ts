import { describe, expect, it } from "vitest";

import {
  MAX_TARGET_REPS,
  MAX_TARGET_SETS,
  MIN_TARGET_REPS,
  MIN_TARGET_SETS,
  clampTargetReps,
  clampTargetSets,
  countExerciseRows,
  resizeExerciseRows,
  type EditableSet,
} from "@/features/journal/routine-plan";

/**
 * 开练页「随手改目标组次」的计算（docs/17 #22）。
 *
 * 守的是两件事：改组数不能碰别的动作、也不能把已经填进去的重量冲掉——
 * 后者是这一屏最容易写错的地方（补行时用了第一行而不是最后一行、
 * 或者重建数组时把 weightKg 丢了）。
 */
function set(exerciseId: string, weightKg = "", reps = "8"): EditableSet {
  return { exerciseId, reps, weightKg, rpe: "" };
}

const BENCH_3 = [set("x-bench-press", "60"), set("x-bench-press", "62.5"), set("x-bench-press", "65")];
const MIXED = [...BENCH_3, set("x-barbell-row", "40", "10"), set("x-barbell-row", "45", "10")];

describe("clampTargetSets / clampTargetReps", () => {
  it("夹在 1–12 组、1–100 次之间", () => {
    expect(clampTargetSets(0)).toBe(MIN_TARGET_SETS);
    expect(clampTargetSets(-3)).toBe(MIN_TARGET_SETS);
    expect(clampTargetSets(99)).toBe(MAX_TARGET_SETS);
    expect(clampTargetReps(0)).toBe(MIN_TARGET_REPS);
    expect(clampTargetReps(1000)).toBe(MAX_TARGET_REPS);
  });

  it("小数取整、NaN 退回最小值（输入框清空时不该炸）", () => {
    expect(clampTargetSets(3.7)).toBe(3);
    expect(clampTargetReps(8.9)).toBe(8);
    expect(clampTargetSets(Number.NaN)).toBe(MIN_TARGET_SETS);
    expect(clampTargetReps(Number.POSITIVE_INFINITY)).toBe(MIN_TARGET_REPS);
  });
});

describe("resizeExerciseRows", () => {
  it("加组时复制最后一行的重量，不是第一行", () => {
    const next = resizeExerciseRows(BENCH_3, "x-bench-press", 4, 8);
    expect(next).toHaveLength(4);
    expect(next[3]).toEqual({ exerciseId: "x-bench-press", reps: "8", weightKg: "65", rpe: "" });
  });

  it("减组从尾部删，前面已填的重量一个字都不动", () => {
    const next = resizeExerciseRows(BENCH_3, "x-bench-press", 2, 8);
    expect(next.map((s) => s.weightKg)).toEqual(["60", "62.5"]);
  });

  it("改次数会改这个动作的每一行", () => {
    const next = resizeExerciseRows(BENCH_3, "x-bench-press", 3, 12);
    expect(next.map((s) => s.reps)).toEqual(["12", "12", "12"]);
  });

  it("别的动作原样保留、相对顺序不变", () => {
    const next = resizeExerciseRows(MIXED, "x-bench-press", 1, 5);
    expect(next.map((s) => s.exerciseId)).toEqual([
      "x-bench-press",
      "x-barbell-row",
      "x-barbell-row",
    ]);
    expect(next.filter((s) => s.exerciseId === "x-barbell-row").map((s) => s.weightKg)).toEqual([
      "40",
      "45",
    ]);
  });

  it("补出来的行紧贴该动作的最后一行，不跑到列表末尾", () => {
    const next = resizeExerciseRows(MIXED, "x-bench-press", 5, 8);
    expect(next.map((s) => s.exerciseId)).toEqual([
      "x-bench-press",
      "x-bench-press",
      "x-bench-press",
      "x-bench-press",
      "x-bench-press",
      "x-barbell-row",
      "x-barbell-row",
    ]);
    expect(next[3].weightKg).toBe("65");
    expect(next[4].weightKg).toBe("65");
  });

  it("这个动作一行都没有时，补在末尾且重量留空（等当场填）", () => {
    const next = resizeExerciseRows(MIXED, "x-squat", 2, 6);
    expect(next).toHaveLength(7);
    expect(next[5]).toEqual({ exerciseId: "x-squat", reps: "6", weightKg: "", rpe: "" });
    expect(next[6]).toEqual({ exerciseId: "x-squat", reps: "6", weightKg: "", rpe: "" });
  });

  it("目标组次超出上限时按上限来，不会原地不动", () => {
    const next = resizeExerciseRows(BENCH_3, "x-bench-press", 99, 8);
    expect(next).toHaveLength(MAX_TARGET_SETS);
  });

  it("空数组 + 加组 → 直接生成该动作的行", () => {
    const next = resizeExerciseRows<EditableSet>([], "x-plank", 3, 1);
    expect(next).toHaveLength(3);
    expect(next.every((s) => s.exerciseId === "x-plank" && s.reps === "1")).toBe(true);
  });
});

describe("countExerciseRows", () => {
  it("只数这个动作的行", () => {
    expect(countExerciseRows(MIXED, "x-bench-press")).toBe(3);
    expect(countExerciseRows(MIXED, "x-barbell-row")).toBe(2);
    expect(countExerciseRows(MIXED, "x-squat")).toBe(0);
  });
});
