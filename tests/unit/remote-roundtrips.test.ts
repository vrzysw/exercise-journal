import { describe, expect, it } from "vitest";

import { EMPTY_JOURNAL_STORE, type JournalStore } from "@/domain";
import { createRemoteJournalAdapter } from "@/data/adapters/remote-journal-adapter";
import { serializeJournal } from "@/data/storage/journal-transfer";
import { countingClient } from "./helpers/counting-client";

/**
 * M6-0：把「现在到底几次往返」钉成数字。
 *
 * 这些数字是**基线**，不是目标。M6-4 把写路径换成 RPC 后，同一组用例的
 * createWorkout / updateWorkout 应当从 3 / 4 降到 1，clearJournal 从 4 降到 1；
 * 届时改断言（数字只能往下走，不能悄悄涨回去）。
 */

const workoutRow = {
  id: "w-1",
  date: "2026-12-01",
  session_name: "周一 · 上肢推",
  duration_min: 60,
  note: null,
  created_at: "2026-12-01T09:00:00.000Z",
  updated_at: "2026-12-01T09:00:00.000Z",
  revision: 2,
  sets: [
    { exercise_id: "x-bench-press", reps: 8, weight_kg: "60.00", rpe: null, position: 0 },
    { exercise_id: "x-bench-press", reps: 8, weight_kg: "62.50", rpe: null, position: 1 },
  ],
};

const input = {
  date: "2026-12-01",
  sessionName: "周一 · 上肢推",
  durationMin: 60,
  note: null,
  sets: [
    { exerciseId: "x-bench-press", reps: 8, weightKg: 60 },
    { exerciseId: "x-bench-press", reps: 8, weightKg: 62.5 },
  ],
};

const log = {
  id: "w-1",
  date: "2026-12-01",
  sessionName: "周一 · 上肢推",
  durationMin: 60,
  note: null,
  sets: [
    { exerciseId: "x-bench-press", reps: 8, weightKg: 60 },
    { exerciseId: "x-bench-press", reps: 8, weightKg: 62.5 },
  ],
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-01T09:00:00.000Z",
  revision: 2,
};

describe("远程适配器往返次数（M6-0 基线）", () => {
  it("listWorkouts：1 次 select", async () => {
    const counting = countingClient(() => ({ data: [workoutRow] }));
    const adapter = createRemoteJournalAdapter(counting.client);

    await adapter.listWorkouts();
    expect(counting.sequence()).toEqual(["workouts:select"]);
  });

  it("createWorkout：迁移在位后 1 次 save_workout（M6-4）", async () => {
    const counting = countingClient();
    const adapter = createRemoteJournalAdapter(counting.client);

    await adapter.createWorkout(input);
    expect(counting.count()).toBe(1);
    expect(counting.sequence()).toEqual(["rpc:save_workout:select"]);
  });

  it("updateWorkout：读旧版 + 1 次 save_workout = 2 次（M6-4）", async () => {
    const counting = countingClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: workoutRow };
      if (call.table === "rpc:save_workout") return { data: { status: "ok", revision: 3 } };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(counting.client);

    const updated = await adapter.updateWorkout("w-1", input);
    expect(updated?.revision).toBe(3);
    expect(counting.count()).toBe(2);
    expect(counting.sequence()).toEqual(["workouts:select", "rpc:save_workout:select"]);
  });

  it("clearJournal：迁移在位后 1 次 clear_journal（M6-4）", async () => {
    const counting = countingClient();
    const adapter = createRemoteJournalAdapter(counting.client);

    await adapter.clearJournal();
    expect(counting.count()).toBe(1);
    expect(counting.sequence()).toEqual(["rpc:clear_journal:select"]);
  });

  it("importJournalText：4 次清空 + 每表一批（M6-5 起与条数无关）", async () => {
    const store: JournalStore = {
      ...EMPTY_JOURNAL_STORE,
      workouts: { "w-1": log },
    };
    const counting = countingClient();
    const adapter = createRemoteJournalAdapter(counting.client);

    await adapter.importJournalText(serializeJournal(store));
    expect(counting.count()).toBe(6);
    expect(counting.sequence()).toEqual([
      "workouts:delete",
      "body_metrics:delete",
      "diet_entries:delete",
      "routines:delete",
      "workouts:insert",
      "workout_sets:insert",
    ]);
  });
});
