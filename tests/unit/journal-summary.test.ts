import { describe, expect, it } from "vitest";
import { summarizeWorkout } from "@/data/repositories/journal";
import type { WorkoutLog } from "@/domain";

function makeLog(sets: WorkoutLog["sets"]): WorkoutLog {
  return {
    id: "w-test",
    date: "2026-11-24",
    sessionName: "测试课",
    sets,
    durationMin: 60,
    note: null,
    createdAt: "2026-11-24T00:00:00.000Z",
    updatedAt: "2026-11-24T00:00:00.000Z",
    revision: 1,
  };
}

describe("summarizeWorkout：训练汇总", () => {
  it("动作种类按「去了重的动作数」算，不是组数", async () => {
    const totals = await summarizeWorkout(
      makeLog([
        { exerciseId: "bench-press", reps: 10, weightKg: 20 },
        { exerciseId: "bench-press", reps: 8, weightKg: 20 },
        { exerciseId: "barbell-row", reps: 5, weightKg: 60 },
      ]),
    );
    expect(totals.exerciseCount).toBe(2);
    expect(totals.setCount).toBe(3);
  });

  it("总容量 = Σ 次数 × 重量，且四舍五入到整数", async () => {
    const totals = await summarizeWorkout(
      makeLog([
        { exerciseId: "a", reps: 10, weightKg: 20 }, // 200
        { exerciseId: "a", reps: 8, weightKg: 20 }, // 160
        { exerciseId: "b", reps: 5, weightKg: 60.5 }, // 302.5
      ]),
    );
    expect(totals.volumeKg).toBe(663); // 662.5 → 663
  });

  it("自重动作（重量 0）不算容量，但算组数与动作数", async () => {
    const totals = await summarizeWorkout(
      makeLog([
        { exerciseId: "pull-up", reps: 8, weightKg: 0 },
        { exerciseId: "push-up", reps: 15, weightKg: 0 },
      ]),
    );
    expect(totals.volumeKg).toBe(0);
    expect(totals.topWeightKg).toBe(0);
    expect(totals.exerciseCount).toBe(2);
    expect(totals.setCount).toBe(2);
  });

  it("最大重量取单组最重，不是累计", async () => {
    const totals = await summarizeWorkout(
      makeLog([
        { exerciseId: "a", reps: 5, weightKg: 40 },
        { exerciseId: "a", reps: 3, weightKg: 80 },
        { exerciseId: "a", reps: 10, weightKg: 30 },
      ]),
    );
    expect(totals.topWeightKg).toBe(80);
  });

  it("空训练返回全零，不抛错", async () => {
    const totals = await summarizeWorkout(makeLog([]));
    expect(totals).toEqual({ exerciseCount: 0, setCount: 0, volumeKg: 0, topWeightKg: 0 });
  });
});
