import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 回归（2026-12-13）：只有「计划」、没有任何训练/饮食/体重记录的库，不是空库。
 *
 * 症状：在 /journal/routines 存了一份计划 → 点「从这份开始练」→ 表单空的、
 * 还提示「这份计划不在了」。根因是 ensureSeeded() 只检查 workouts/dietEntries/
 * bodyMetrics，三者全空就整库写示例数据，把 routines 一起盖掉。
 */
const KEY = "exercise.journal.v2";
const SEEDED_KEY = "exercise.journal.seeded";

class FakeStorage {
  map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

let fake: FakeStorage;

beforeEach(() => {
  vi.resetModules();
  fake = new FakeStorage();
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: fake as unknown as Storage,
  };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

const routineOnlyStore = {
  version: 2,
  workouts: {},
  dietEntries: {},
  bodyMetrics: {},
  routines: {
    "r-keep-me": {
      id: "r-keep-me",
      name: "只有计划",
      note: null,
      items: [{ exerciseId: "x-bench-press", targetSets: 3, targetReps: 8, note: null }],
      createdAt: "2026-12-13T10:00:00.000Z",
      updatedAt: "2026-12-13T10:00:00.000Z",
      revision: 1,
    },
  },
};

describe("示例数据播种：不许覆盖用户已有的计划", () => {
  it("只有计划时 ensureSeeded 不写示例数据，计划原样保留", async () => {
    fake.setItem(KEY, JSON.stringify(routineOnlyStore));
    const { ensureSeeded } = await import("@/data/repositories/journal.local");

    await ensureSeeded();

    const store = JSON.parse(fake.getItem(KEY) ?? "{}") as {
      workouts: Record<string, unknown>;
      routines: Record<string, unknown>;
    };
    expect(Object.keys(store.routines)).toEqual(["r-keep-me"]);
    expect(Object.keys(store.workouts)).toHaveLength(0);
    expect(fake.getItem(SEEDED_KEY)).not.toBeNull();
  });

  it("真·空库仍然播种（否则新用户看不到示例）", async () => {
    const { ensureSeeded } = await import("@/data/repositories/journal.local");
    await ensureSeeded();

    const store = JSON.parse(fake.getItem(KEY) ?? "{}") as {
      workouts: Record<string, unknown>;
    };
    expect(Object.keys(store.workouts).length).toBeGreaterThan(0);
  });
});
