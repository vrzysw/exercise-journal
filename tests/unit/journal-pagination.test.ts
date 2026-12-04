import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { countingClient } from "./helpers/counting-client";
import { listWorkouts, listWorkoutsPage, listDietEntriesPage } from "@/data/repositories";
import { resetJournalAdapter } from "@/data/adapters";

/**
 * M6-2：分页读。
 *
 * 为什么值得单独一组：以前列表页一打开就 `select *` 整本日志（含所有组次），
 * 记录攒到几百条时首屏会慢得没有理由。分页之后必须守住两件事：
 *   ① 本机与云端**同一套语义**（排序、since 边界、空页）；
 *   ② 云端真的只发一次带 `.range()` 的请求，不是悄悄退化成全量再切。
 */

class FakeStorage implements Storage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

const DATES = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"];

beforeEach(async () => {
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: new FakeStorage() as unknown as Storage,
  };
  resetJournalAdapter();
  // 从新到旧各建一条，组次留空也要能建（createWorkout 要求至少一组？见下方注释）
  for (const date of DATES) {
    await import("@/data/repositories").then(({ createWorkout }) =>
      createWorkout({
        date,
        sessionName: `分页 ${date}`,
        durationMin: 30,
        note: null,
        sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 40 }],
      }),
    );
  }
});

afterEach(() => {
  resetJournalAdapter();
});

describe("本机分页：语义与云端一致", () => {
  it("按日期倒序切页，页与页之间不重不漏", async () => {
    const first = await listWorkoutsPage({ limit: 2 });
    const second = await listWorkoutsPage({ limit: 2, offset: 2 });

    expect(first.map((w) => w.date)).toEqual(["2026-11-05", "2026-11-04"]);
    expect(second.map((w) => w.date)).toEqual(["2026-11-03", "2026-11-02"]);
    expect(new Set([...first, ...second].map((w) => w.id)).size).toBe(4);
  });

  it("since 当天算在窗口内", async () => {
    const page = await listWorkoutsPage({ limit: 10, since: "2026-11-03" });
    expect(page.map((w) => w.date)).toEqual(["2026-11-05", "2026-11-04", "2026-11-03"]);
  });

  it("limit 0 给空页，不报错也不偷偷给一条", async () => {
    expect(await listWorkoutsPage({ limit: 0 })).toHaveLength(0);
    expect(await listDietEntriesPage({ limit: 0 })).toHaveLength(0);
  });

  it("全量读仍然拿得到全部（导出/合并还要用它）", async () => {
    expect(await listWorkouts()).toHaveLength(DATES.length);
  });
});

describe("云端分页：只发一次带 range 的请求", () => {
  const workoutRow = {
    id: "w-1",
    date: "2026-11-05",
    session_name: "云端分页",
    duration_min: 30,
    note: null,
    created_at: "2026-11-05T09:00:00.000Z",
    updated_at: "2026-11-05T09:00:00.000Z",
    revision: 1,
    sets: [],
  };

  it("limit/offset 翻成闭区间 range，且补 created_at 次序", async () => {
    const counting = countingClient(() => ({ data: [workoutRow] }));
    const { createRemoteJournalAdapter } = await import("@/data/adapters");
    const adapter = createRemoteJournalAdapter(counting.client);

    const page = await adapter.listWorkoutsPage({ limit: 50, offset: 100 });

    expect(counting.count("workouts")).toBe(1);
    expect(counting.calls[0].filters?.range).toEqual([100, 149]);
    expect(counting.calls[0].filters?.order).toEqual([
      ["date", false],
      ["created_at", false],
    ]);
    expect(page).toHaveLength(1);
    expect(page[0].id).toBe("w-1");
  });

  it("since 走 gte(date)，不是取回来再过滤", async () => {
    const counting = countingClient(() => ({ data: [] }));
    const { createRemoteJournalAdapter } = await import("@/data/adapters");
    const adapter = createRemoteJournalAdapter(counting.client);

    await adapter.listWorkoutsPage({ limit: 20, since: "2026-09-01" });

    expect(counting.calls[0].filters?.gte).toEqual(["date", "2026-09-01"]);
    expect(counting.calls[0].filters?.range).toEqual([0, 19]);
  });

  it("饮食分页用同一套边界", async () => {
    const counting = countingClient(() => ({
      data: [
        {
          id: "d-1",
          date: "2026-11-05",
          slot: "breakfast",
          food_id: "f-oat",
          grams: 80,
          created_at: "2026-11-05T08:00:00.000Z",
        },
      ],
    }));
    const { createRemoteJournalAdapter } = await import("@/data/adapters");
    const adapter = createRemoteJournalAdapter(counting.client);

    const page = await adapter.listDietEntriesPage({ limit: 10, offset: 5, since: "2026-11-01" });

    expect(counting.count("diet_entries")).toBe(1);
    expect(counting.calls[0].filters?.range).toEqual([5, 14]);
    expect(counting.calls[0].filters?.gte).toEqual(["date", "2026-11-01"]);
    expect(page[0].id).toBe("d-1");
  });
});
