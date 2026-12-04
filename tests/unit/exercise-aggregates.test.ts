import { describe, expect, it } from "vitest";

import { countingClient } from "./helpers/counting-client";
import { createRemoteJournalAdapter } from "@/data/adapters/remote-journal-adapter";
import { JournalDataError } from "@/data/sync/transport-error";

/**
 * M6-6：进度页的聚合读。
 *
 * 验收点不是「SQL 对不对」（那要云端跑 0003），而是这层壳别把口径弄丢：
 * numeric 从 PostgREST 回来可能是字符串、1RM 可能为 null、
 * 有没有 `today` 决定数据库拿 current_date 还是调用方给的日期。
 */

describe("动作聚合 RPC（M6-6）", () => {
  it("exercise_records：numeric 字符串转数字，1RM null 保留", async () => {
    const { client, calls } = countingClient((call) => {
      if (call.table === "rpc:exercise_records") {
        return {
          data: [
            {
              workout_id: "w-1",
              date: "2026-11-20",
              session_name: "推日",
              created_at: "2026-11-20T09:00:00.000Z",
              set_count: 3,
              reps: 24,
              volume_kg: "1020.50",
              top_set_kg: "80.00",
              top_set_reps: 5,
              best_set_volume_kg: "450.00",
              max_reps: 10,
              estimated_one_rm_kg: "93.33",
            },
            {
              workout_id: "w-2",
              date: "2026-11-27",
              session_name: "自重",
              created_at: "2026-11-27T09:00:00.000Z",
              set_count: 3,
              reps: 30,
              volume_kg: "0.00",
              top_set_kg: "0.00",
              top_set_reps: 0,
              best_set_volume_kg: "0.00",
              max_reps: 12,
              estimated_one_rm_kg: null,
            },
          ],
        };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const rows = await adapter.listExerciseRecords("x-bench-press", { today: "2026-12-01" });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      workoutId: "w-1",
      setCount: 3,
      volumeKg: 1020.5,
      topSetKg: 80,
      bestSetVolumeKg: 450,
      estimatedOneRmKg: 93.33,
    });
    expect(rows[1].estimatedOneRmKg).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0].payload).toEqual({ p_exercise_id: "x-bench-press", p_today: "2026-12-01" });
  });

  it("没给 today 就不传 p_today（让数据库按 current_date 算）", async () => {
    const { client, calls } = countingClient(() => ({ data: [] }));
    const adapter = createRemoteJournalAdapter(client);

    await adapter.listExerciseRecords("x-squat");

    expect(calls[0].payload).toEqual({ p_exercise_id: "x-squat" });
  });

  it("exercise_summary：一次取回所有练过的动作", async () => {
    const { client, calls } = countingClient((call) => {
      if (call.table === "rpc:exercise_summary") {
        return {
          data: [
            {
              exercise_id: "x-squat",
              sessions: "4",
              set_count: "12",
              volume_kg: "3200.00",
              top_set_kg: "100.00",
              max_reps: "8",
              last_date: "2026-11-28",
            },
          ],
        };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const rows = await adapter.listExerciseSummary({ today: "2026-12-01" });

    expect(rows).toEqual([
      {
        exerciseId: "x-squat",
        sessions: 4,
        setCount: 12,
        volumeKg: 3200,
        topSetKg: 100,
        maxReps: 8,
        lastDate: "2026-11-28",
      },
    ]);
    expect(calls[0].payload).toEqual({ p_today: "2026-12-01" });
  });

  it("RPC 被拒：保留 PostgREST code，界面仍是一句人话", async () => {
    const { client } = countingClient((call) =>
      call.table === "rpc:exercise_records"
        ? { error: { message: "permission denied for function exercise_records", code: "42501" } }
        : undefined,
    );
    const adapter = createRemoteJournalAdapter(client);

    const error = await adapter.listExerciseRecords("x-squat").catch((err: unknown) => err);

    expect(error).toBeInstanceOf(JournalDataError);
    expect((error as JournalDataError).code).toBe("42501");
    expect((error as Error).message).toContain("读取动作历史失败");
  });
});
