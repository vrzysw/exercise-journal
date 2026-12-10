import { describe, expect, it } from "vitest";

import { createRemoteJournalAdapter } from "@/data/adapters/remote-journal-adapter";
import type { WorkoutLog } from "@/domain";
import { countingClient } from "./helpers/counting-client";

/**
 * 断网队列重放的「半截写入」自愈（P2 create 幂等，2026-12-10）。
 *
 * 场景：create 已经写了主行，但组次没落（网断在第二次请求）。
 * 重放时 restoreWorkout 看到「同 id + 同 revision + 同日期/主题」但指纹不同——
 * 以前会判 conflict，队列永远卡住；现在按本次重放补齐。
 * 别的设备真改过（revision 不同）仍然必须判 conflict。
 */

const createdAt = "2026-12-01T09:00:00.000Z";

const setA = { exercise_id: "x-bench-press", reps: 8, weight_kg: "60.00", rpe: null, position: 0 };

function row(over: Record<string, unknown> = {}) {
  return {
    id: "w-1",
    date: "2026-12-01",
    session_name: "周一手臂",
    duration_min: 60,
    note: null,
    created_at: createdAt,
    updated_at: createdAt,
    revision: 2,
    sets: [setA],
    ...over,
  };
}

const log: WorkoutLog = {
  id: "w-1",
  date: "2026-12-01",
  sessionName: "周一手臂",
  durationMin: 60,
  note: null,
  sets: [
    { exerciseId: "x-bench-press", reps: 8, weightKg: 60 },
    { exerciseId: "x-bench-press", reps: 8, weightKg: 62.5 },
  ],
  createdAt,
  updatedAt: createdAt,
  revision: 2,
};

describe("restoreWorkout：半截重放自愈", () => {
  it("同 id + 同 revision 但组次缺一行：不判 conflict，补齐后返回 ok", async () => {
    const counting = countingClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: row() };
      if (call.table === "workouts" && call.op === "upsert") return { data: null };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(counting.client);

    await expect(adapter.restoreWorkout(log)).resolves.toBe("restored");
    // 一次读 + 一次 upsert；不再多出来回
    expect(counting.count("workouts")).toBe(2);
  });

  it("别的设备改过（revision 不同）仍然判 conflict，不覆盖", async () => {
    const counting = countingClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: row({ revision: 3 }) };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(counting.client);

    await expect(adapter.restoreWorkout(log)).resolves.toBe("conflict");
    expect(counting.count("workouts")).toBe(1);
  });
});
