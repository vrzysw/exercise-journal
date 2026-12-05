
import { describe, expect, it } from "vitest";

import { listRelativeStrength, listTrainedExercises, relativeStrengthFromSummary } from "@/domain";
import type { WorkoutLog, WorkoutSet } from "@/domain";

function workout(id: string, date: string, sets: WorkoutSet[]): WorkoutLog {
  const createdAt = `${date}T10:00:00.000Z`;
  return {
    id,
    date,
    sessionName: "测试",
    sets,
    durationMin: 60,
    note: null,
    createdAt,
    updatedAt: createdAt,
    revision: 1,
  };
}

const bench = (reps: number, weightKg: number): WorkoutSet => ({
  exerciseId: "bench-press",
  reps,
  weightKg,
});

const pullUp = (reps: number): WorkoutSet => ({ exerciseId: "pull-up", reps, weightKg: 0 });

/**
 * docs/17 #32：相对力量（跨动作可比的那把尺）。
 *
 * 这些用例钉的是**口径**，不是覆盖率：
 *   · 用「那天或之前最近的一条体重」，绝不拿后面的体重（时间倒流）；
 *   · 体重过期（>30 天）就不算倍数，而不是拿三个月前的体重硬除；
 *   · 算不出来的行要**留在列表里**并写明原因——「比不了」本身是信息。
 */
describe("相对力量（docs/17 #32）", () => {
  const weights = [
    { date: "2026-11-01", weightKg: 80 },
    { date: "2026-11-10", weightKg: 78 },
    { date: "2026-11-20", weightKg: 76 },
  ];

  it("用「那天或之前最近的一条体重」算倍数", () => {
    const rows = listRelativeStrength(
      [workout("w1", "2026-11-11", [bench(5, 78)])],
      weights,
    );

    expect(rows).toHaveLength(1);
    // 11-11 之前最近的是 11-10 的 78 kg → 78 / 78 = 1
    expect(rows[0].bodyWeightKg).toBe(78);
    expect(rows[0].bodyWeightDate).toBe("2026-11-10");
    expect(rows[0].ratio).toBe(1);
    expect(rows[0].missingReason).toBeNull();
  });

  it("绝不拿训练之后的体重（不泄漏未来）", () => {
    const rows = listRelativeStrength(
      [workout("w1", "2026-11-05", [bench(5, 80)])],
      weights,
    );

    // 11-05 之后才有 11-10、11-20 的体重，不能用；只能退回 11-01 的 80
    expect(rows[0].bodyWeightDate).toBe("2026-11-01");
    expect(rows[0].ratio).toBe(1);
  });

  it("体重过期（>30 天）就不算倍数，并说明为什么", () => {
    // 11-20 → 12-25 是 35 天，超过阈值；正好 30 天仍算有效（边界含在上面那条用例里）
    const rows = listRelativeStrength(
      [workout("w1", "2026-12-25", [bench(5, 90)])],
      weights,
    );

    expect(rows[0].ratio).toBeNull();
    expect(rows[0].missingReason).toBe("stale-body-weight");
    // 体重本身仍然给出来（让人知道该重记一次），只是不算倍数
    expect(rows[0].bodyWeightKg).toBe(76);
  });

  it("一天都没记体重：保留这一行，原因写 no-body-weight", () => {
    const rows = listRelativeStrength([workout("w1", "2026-11-11", [bench(5, 90)])], []);

    expect(rows).toHaveLength(1);
    expect(rows[0].topSetKg).toBe(90);
    expect(rows[0].ratio).toBeNull();
    expect(rows[0].missingReason).toBe("no-body-weight");
  });

  it("自重动作没有相对力量（分母是体重、分子是 0）", () => {
    const rows = listRelativeStrength(
      [workout("w1", "2026-11-11", [pullUp(10)])],
      weights,
    );

    expect(rows[0].ratio).toBeNull();
    expect(rows[0].missingReason).toBe("bodyweight-exercise");
  });

  it("能比的按倍数倒序，算不出的排在后面", () => {
    const rows = listRelativeStrength(
      [
        workout("w1", "2026-11-11", [bench(5, 78), { exerciseId: "squat", reps: 5, weightKg: 117 }]),
        workout("w2", "2026-11-12", [pullUp(8)]),
      ],
      weights,
    );

    expect(rows.map((r) => r.exerciseId)).toEqual(["squat", "bench-press", "pull-up"]);
    expect(rows[0].ratio).toBe(1.5);
    expect(rows[1].ratio).toBe(1);
    expect(rows[2].ratio).toBeNull();
  });

  it("倍数四舍五入到两位小数", () => {
    const rows = listRelativeStrength(
      [workout("w1", "2026-11-11", [bench(5, 95)])],
      [{ date: "2026-11-10", weightKg: 76 }],
    );

    expect(rows[0].ratio).toBe(1.25);
  });

  it("示例数据不进相对力量（和训练进度同一口径）", () => {
    const rows = listRelativeStrength(
      [workout("demo-workout-1", "2026-11-11", [bench(5, 200)])],
      weights,
    );

    expect(rows).toHaveLength(0);
  });

  it("未来日期的训练不算（沿用 today 口径）", () => {
    const rows = listRelativeStrength(
      [workout("w1", "2027-01-01", [bench(5, 100)])],
      weights,
      { today: "2026-12-01" },
    );

    expect(rows).toHaveLength(0);
  });
});

/**
 * M6-6b：进度页不再拉全量训练，而是用 `exercise_summary` 的汇总行算相对力量。
 * 这条用例钉的是「两条路径必须逐行相等」——口径一旦分叉，用户会在两张表里
 * 看到同一个动作两个倍数。
 */
describe("从汇总行算相对力量（M6-6b）", () => {
  const weights = [
    { date: "2026-11-01", weightKg: 80 },
    { date: "2026-11-10", weightKg: 78 },
  ];
  const workouts = [
    workout("w1", "2026-11-11", [bench(5, 78), { exerciseId: "squat", reps: 5, weightKg: 117 }]),
    workout("w2", "2026-11-12", [pullUp(8)]),
  ];

  it("与 listRelativeStrength 逐行一致", () => {
    const fromWorkouts = listRelativeStrength(workouts, weights);
    const fromSummary = relativeStrengthFromSummary(listTrainedExercises(workouts), weights);

    expect(fromSummary).toEqual(fromWorkouts);
  });

  it("算不出的原因照样保留（自重 / 没体重 / 体重过期）", () => {
    const rows = relativeStrengthFromSummary(
      listTrainedExercises([
        workout("w1", "2026-11-11", [pullUp(8)]),
        workout("w2", "2026-11-12", [bench(5, 80)]),
      ]),
      [{ date: "2026-08-01", weightKg: 80 }],
    );

    expect(rows.find((row) => row.exerciseId === "pull-up")?.missingReason).toBe(
      "bodyweight-exercise",
    );
    expect(rows.find((row) => row.exerciseId === "bench-press")?.missingReason).toBe(
      "stale-body-weight",
    );
  });
});
