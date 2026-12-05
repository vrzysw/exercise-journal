import { describe, expect, it } from "vitest";

import { createRemoteJournalAdapter } from "@/data/adapters/remote-journal-adapter";

import { countingClient } from "./helpers/counting-client";

/**
 * M6-6b：进度页只数「次训练 / 周频」，不该把整本训练（含全部组次）拉下来。
 * 这条用例钉两件事：只 select 两列、按日期倒序；示例数据要能被认出来。
 */
describe("只取日期的训练列表（M6-6b）", () => {
  it("云端只 select id,date，按日期倒序，一次往返", async () => {
    const { client, calls } = countingClient((call) => {
      if (call.table === "workouts" && call.op === "select") {
        return {
          data: [
            { id: "w-2", date: "2026-02-02" },
            { id: "demo-1", date: "2026-01-01" },
          ],
        };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const rows = await adapter.listWorkoutDates();

    expect(rows).toEqual([
      { date: "2026-02-02", demo: false },
      { date: "2026-01-01", demo: true },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0].payload).toBe("id, date");
    expect(calls[0].filters?.order).toEqual([["date", false]]);
  });

  it("出错时抛人话并保留 PostgREST code", async () => {
    const { client } = countingClient((call) =>
      call.table === "workouts" && call.op === "select"
        ? { error: { message: "permission denied for table workouts", code: "42501" } }
        : undefined,
    );
    const adapter = createRemoteJournalAdapter(client);

    const error = (await adapter.listWorkoutDates().catch((err: unknown) => err)) as {
      message: string;
      code?: string;
    };

    expect(error.message).toContain("读取训练日期失败");
    expect(error.message).toContain("permission denied");
    expect(error.code).toBe("42501");
  });
});
