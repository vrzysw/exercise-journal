import { describe, expect, it } from "vitest";

import {
  EMPTY_JOURNAL_STORE,
  type JournalStore,
  type WorkoutLog,
} from "@/domain";
import { createRemoteJournalAdapter, IMPORT_BATCH_SIZE } from "@/data/adapters/remote-journal-adapter";
import { serializeJournal } from "@/data/storage/journal-transfer";
import { TransportFailure } from "@/data/sync/transport-error";

import { countingClient } from "./helpers/counting-client";

/**
 * M6-5：导入按表分批，别一条一请求。
 *
 * 1000 条训练 + 上千组次如果逐条 insert，是 2000+ 次往返；
 * 分批 100 后应当降到十几次，而且失败能指到「哪一批的哪几条」。
 */

function storeWithWorkouts(count: number): JournalStore {
  const workouts: Record<string, WorkoutLog> = {};
  for (let index = 0; index < count; index += 1) {
    const id = `w-import-${index}`;
    workouts[id] = {
      id,
      date: "2026-01-01",
      sessionName: `批量 ${index}`,
      durationMin: 30,
      note: null,
      sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
      createdAt: "2026-01-01T09:00:00.000Z",
      updatedAt: "2026-01-01T09:00:00.000Z",
      revision: 1,
    };
  }
  return { ...EMPTY_JOURNAL_STORE, workouts };
}

describe("导入分批（M6-5）", () => {
  it("250 条训练只有 10 次往返（4 清空 + 3 批训练 + 3 批组次）", async () => {
    const { client, calls, count } = countingClient();
    const adapter = createRemoteJournalAdapter(client);

    await adapter.importJournalText(serializeJournal(storeWithWorkouts(250)));

    // workouts 表共 4 次：1 次清空 + 3 次分批插入；组次 3 次
    expect(count("workouts")).toBe(4);
    expect(count("workout_sets")).toBe(3);
    expect(calls).toHaveLength(10);
    // 每批不超过 100 条，且第一批是满的
    const workoutInserts = calls.filter((call) => call.table === "workouts" && call.op === "insert");
    expect((workoutInserts[0].payload as unknown[]).length).toBe(IMPORT_BATCH_SIZE);
    expect((workoutInserts[2].payload as unknown[]).length).toBe(50);
  });

  it("1000 条记录（500 训练 + 500 组次）14 次往返，守住 ≤15 的验收线", async () => {
    const { client, calls } = countingClient();
    const adapter = createRemoteJournalAdapter(client);

    await adapter.importJournalText(serializeJournal(storeWithWorkouts(500)));

    // 4 清空 + 5 批训练 + 5 批组次 = 14
    expect(calls).toHaveLength(14);
    expect(calls.length).toBeLessThanOrEqual(15);
  });

  it("最后一批被服务端拒掉：记下这一批，后面仍然继续写", async () => {
    const { client, calls, count } = countingClient((call) => {
      if (call.table === "workouts" && call.op === "insert") {
        const rows = call.payload as unknown[];
        if (rows.length === 50) return { error: { message: "constraint failed", code: "23514" } };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const error = await adapter.importJournalText(serializeJournal(storeWithWorkouts(250))).catch(
      (err: unknown) => err,
    );

    expect((error as Error).message).toContain("50 条没写进去");
    // 失败的那一批不挡后面的组次写入
    expect(count("workout_sets")).toBe(3);
    expect(calls.some((call) => call.table === "workout_sets" && call.op === "insert")).toBe(true);
  });

  it("断网立刻停：不把后面每一批都刷成同一个网络错误", async () => {
    const { client, calls } = countingClient((call) => {
      if (call.table === "workouts" && call.op === "insert") {
        return { error: { message: "", code: "", status: 0 } };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const error = await adapter.importJournalText(serializeJournal(storeWithWorkouts(250))).catch(
      (err: unknown) => err,
    );

    expect(error).toBeInstanceOf(TransportFailure);
    expect(calls.filter((call) => call.table === "workouts" && call.op === "insert")).toHaveLength(1);
  });
});
