import { describe, expect, it } from "vitest";

import { findLastSet, suggestNextWeight } from "@/domain";
import type { WorkoutLog } from "@/domain";

const workout = (id: string, date: string, sets: WorkoutLog["sets"]): WorkoutLog => ({
  id,
  date,
  sessionName: "测试",
  durationMin: null,
  note: null,
  revision: 1,
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
  sets,
});

describe("suggestNextWeight（#18 保守进阶）", () => {
  it("没有上次记录 → 不给数字", () => {
    const result = suggestNextWeight(null);
    expect(result.weightKg).toBeNull();
    expect(result.reason).toContain("还没有");
  });

  it("次数没到目标 → 保持", () => {
    const result = suggestNextWeight({ weightKg: 60, reps: 6 }, { targetReps: 8 });
    expect(result.weightKg).toBe(60);
    expect(result.increased).toBe(false);
    expect(result.reason).toContain("先保持");
  });

  it("RPE 超过上限 → 保持，即使次数达标", () => {
    const result = suggestNextWeight({ weightKg: 60, reps: 8, rpe: 9.5 }, { maxRpe: 8 });
    expect(result.weightKg).toBe(60);
    expect(result.reason).toContain("偏吃力");
  });

  it("上肢达标 → +2.5% 取 2.5 的整数倍", () => {
    const result = suggestNextWeight({ weightKg: 60, reps: 8, rpe: 7 });
    expect(result.weightKg).toBe(62.5);
    expect(result.increased).toBe(true);
    expect(result.reason).toContain("62.5");
  });

  it("下肢达标 → +5%，且不超过 10 kg", () => {
    const result = suggestNextWeight(
      { weightKg: 100, reps: 8, rpe: 7 },
      { lowerBody: true },
    );
    expect(result.weightKg).toBe(105);

    const capped = suggestNextWeight(
      { weightKg: 300, reps: 8, rpe: 7 },
      { lowerBody: true },
    );
    expect(capped.weightKg).toBe(310);
  });

  it("小重量也至少加一个步进（不因为四舍五入原地踏步）", () => {
    const result = suggestNextWeight({ weightKg: 2.5, reps: 10, rpe: 6 }, { targetReps: 8 });
    expect(result.weightKg).toBe(5);
  });
});

describe("findLastSet（从最近训练里取该动作最重的一组）", () => {
  it("按传入顺序找最近一条，取最重那组", () => {
    const logs = [
      workout("w2", "2026-03-02", [
        { exerciseId: "x-squat", reps: 8, weightKg: 80 },
        { exerciseId: "x-squat", reps: 6, weightKg: 85 },
      ]),
      workout("w1", "2026-03-01", [{ exerciseId: "x-squat", reps: 10, weightKg: 70 }]),
    ];
    expect(findLastSet(logs, "x-squat")).toEqual({ weightKg: 85, reps: 6, rpe: null });
  });

  it("没有这个动作或全是 0 重量 → null", () => {
    const logs = [workout("w1", "2026-03-01", [{ exerciseId: "x-squat", reps: 10, weightKg: 0 }])];
    expect(findLastSet(logs, "x-squat")).toBeNull();
    expect(findLastSet([], "x-squat")).toBeNull();
  });
});
