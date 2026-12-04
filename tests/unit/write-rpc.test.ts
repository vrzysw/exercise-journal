import { describe, expect, it } from "vitest";

import { createRemoteJournalAdapter } from "@/data/adapters/remote-journal-adapter";
import type { WorkoutInput } from "@/data/repositories/journal.local";

import { countingClient, type CountedCall } from "./helpers/counting-client";

/**
 * M6-4：写路径改走 `save_workout` / `save_routine` / `clear_journal`。
 *
 * 三条要守住的：
 * 1. 迁移执行后 = 1 次 RPC（原来 create 3 次、update 4 次、clear 4 次）；
 * 2. 迁移没执行（PGRST202/42883）= 自动退回旧写法，**保存不能失败**；
 * 3. 乐观锁冲突仍是「返回 null、不覆盖」，与 0001 的语义一致。
 */

const input: WorkoutInput = {
  date: "2026-01-02",
  sessionName: "RPC 测试",
  durationMin: 30,
  note: null,
  sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
};

const existingRow = {
  id: "w-1",
  date: "2026-01-01",
  session_name: "旧记录",
  duration_min: 30,
  note: null,
  revision: 1,
  created_at: "2026-01-01T09:00:00.000Z",
  updated_at: "2026-01-01T09:00:00.000Z",
  sets: [{ exercise_id: "x-bench-press", reps: 8, weight_kg: 60, rpe: null, position: 0 }],
};

const missingFunction = {
  message: "Could not find the function public.save_workout(p_sets, p_workout) in the schema cache",
  code: "PGRST202",
};

function rpcCall(calls: readonly CountedCall[], name: string): CountedCall[] {
  return calls.filter((call) => call.table === `rpc:${name}`);
}

describe("写路径 RPC（M6-4）", () => {
  it("新建训练：迁移在位时只发 1 次 save_workout", async () => {
    const { client, calls } = countingClient((call) =>
      call.table === "rpc:save_workout" ? { data: { status: "ok", revision: 1 } } : undefined,
    );
    const adapter = createRemoteJournalAdapter(client);

    const created = await adapter.createWorkout(input);

    expect(created.revision).toBe(1);
    expect(calls).toHaveLength(1);
    expect(rpcCall(calls, "save_workout")).toHaveLength(1);
    // 组次随 RPC 一起写，不再单独 delete/insert
    expect(calls.some((call) => call.table === "workout_sets")).toBe(false);
  });

  it("更新遇到冲突：返回 null，不覆盖对方，也不再写组次", async () => {
    const { client, calls } = countingClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: existingRow };
      if (call.table === "rpc:save_workout") return { data: { status: "conflict" } };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const updated = await adapter.updateWorkout("w-1", input);

    expect(updated).toBeNull();
    expect(rpcCall(calls, "save_workout")).toHaveLength(1);
    expect(calls.some((call) => call.table === "workouts" && call.op === "update")).toBe(false);
    expect(calls.some((call) => call.table === "workout_sets")).toBe(false);
  });

  it("函数还没建出来（PGRST202）：退回旧写法，保存仍然成功", async () => {
    const { client, calls } = countingClient((call) =>
      call.table === "rpc:save_workout" ? { error: missingFunction } : undefined,
    );
    const adapter = createRemoteJournalAdapter(client);

    const created = await adapter.createWorkout(input);

    expect(created.revision).toBe(1);
    expect(rpcCall(calls, "save_workout")).toHaveLength(1);
    // 回退路径：insert 训练 + 清空组次 + 插入组次
    expect(calls.filter((call) => call.table === "workouts" && call.op === "insert")).toHaveLength(1);
    expect(calls.filter((call) => call.table === "workout_sets")).toHaveLength(2);
  });

  it("清空：迁移在位时 1 次 clear_journal，不再是 4 次 delete", async () => {
    const { client, calls } = countingClient((call) =>
      call.table === "rpc:clear_journal" ? { data: null } : undefined,
    );
    const adapter = createRemoteJournalAdapter(client);

    await adapter.clearJournal();

    expect(calls).toHaveLength(1);
    expect(rpcCall(calls, "clear_journal")).toHaveLength(1);
  });

  it("清空：函数不存在时退回 4 张表串行 delete", async () => {
    const { client, calls } = countingClient((call) =>
      call.table === "rpc:clear_journal"
        ? { error: { message: "Could not find the function public.clear_journal()", code: "PGRST202" } }
        : undefined,
    );
    const adapter = createRemoteJournalAdapter(client);

    await adapter.clearJournal();

    expect(rpcCall(calls, "clear_journal")).toHaveLength(1);
    expect(calls.filter((call) => call.op === "delete").map((call) => call.table)).toEqual([
      "workouts",
      "body_metrics",
      "diet_entries",
      "routines",
    ]);
  });

  it("新建计划：迁移在位时只发 1 次 save_routine", async () => {
    const { client, calls } = countingClient((call) =>
      call.table === "rpc:save_routine" ? { data: { status: "ok", revision: 1 } } : undefined,
    );
    const adapter = createRemoteJournalAdapter(client);

    const created = await adapter.createRoutine({
      name: "RPC 计划",
      items: [{ exerciseId: "x-bench-press", targetSets: 3, targetReps: 8 }],
    });

    expect(created.revision).toBe(1);
    expect(calls).toHaveLength(1);
    expect(rpcCall(calls, "save_routine")).toHaveLength(1);
  });
});
