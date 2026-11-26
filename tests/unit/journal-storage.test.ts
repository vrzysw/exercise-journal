import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  JOURNAL_STORAGE_KEY,
  clearStore,
  hasLocalStorage,
  isSeeded,
  markSeeded,
  readStore,
  writeStore,
} from "@/data/storage/journal-storage";
import { EMPTY_JOURNAL_STORE, type JournalStore } from "@/domain";

/**
 * 假 localStorage：只需要 Storage 接口里被用到的那几个方法。
 * 真浏览器里它有配额、有隐私模式抛错——这里用 failWrite 模拟前者。
 */
class FakeStorage {
  private map = new Map<string, string>();
  failWrite = false;

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrite) throw new Error("QuotaExceededError");
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  get length(): number {
    return this.map.size;
  }
}

let fake: FakeStorage;

function installWindow(): void {
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: fake as unknown as Storage,
  };
}

function removeWindow(): void {
  delete (globalThis as unknown as { window?: unknown }).window;
}

const sampleStore: JournalStore = {
  version: 1,
  workouts: {
    "w-1": {
      id: "w-1",
      date: "2026-11-24",
      sessionName: "下肢 · 蹲",
      sets: [{ exerciseId: "back-squat", reps: 5, weightKg: 80 }],
      durationMin: 50,
      note: null,
      createdAt: "2026-11-24T08:00:00.000Z",
      updatedAt: "2026-11-24T08:00:00.000Z",
      revision: 1,
    },
  },
  dietEntries: {},
  bodyMetrics: {},
  routines: {},
};

beforeEach(() => {
  fake = new FakeStorage();
  installWindow();
});

afterEach(() => {
  removeWindow();
});

describe("journal-storage：读写往返", () => {
  it("写进去再读出来，训练记录一字不差", () => {
    writeStore(sampleStore);
    const back = readStore();
    expect(back.workouts["w-1"].sessionName).toBe("下肢 · 蹲");
    expect(back.workouts["w-1"].sets).toHaveLength(1);
  });

  it("没有写过时读到空 store", () => {
    expect(readStore()).toEqual(EMPTY_JOURNAL_STORE);
  });

  it("JSON 坏了返回空 store 而不是抛错（一条坏数据不该让页面白屏）", () => {
    fake.setItem(JOURNAL_STORAGE_KEY, "{ 这不是 JSON");
    expect(() => readStore()).not.toThrow();
    expect(readStore()).toEqual(EMPTY_JOURNAL_STORE);
  });

  it("结构缺字段时补齐，不会把 undefined 漏给调用方", () => {
    fake.setItem(JOURNAL_STORAGE_KEY, JSON.stringify({ workouts: {} }));
    const back = readStore();
    expect(back.version).toBe(1);
    expect(back.dietEntries).toEqual({});
    expect(back.bodyMetrics).toEqual({});
  });

  it("配额爆了（setItem 抛错）不炸页面，但要如实汇报 quota", () => {
    fake.failWrite = true;
    let outcome: string | undefined;
    expect(() => {
      outcome = writeStore(sampleStore);
    }).not.toThrow();
    expect(outcome).toBe("quota");
  });

  it("正常写入汇报 ok——上层靠它决定要不要提示用户", () => {
    expect(writeStore(sampleStore)).toBe("ok");
  });
});

describe("journal-storage：清空与播种标记", () => {
  it("clearStore 只清 store，不动「已播种」标记", () => {
    writeStore(sampleStore);
    markSeeded();
    clearStore();
    expect(readStore()).toEqual(EMPTY_JOURNAL_STORE);
    expect(isSeeded()).toBe(true);
  });

  it("播种标记默认 false，markSeeded 之后 true", () => {
    expect(isSeeded()).toBe(false);
    markSeeded();
    expect(isSeeded()).toBe(true);
  });
});

describe("journal-storage：服务端没有 localStorage", () => {
  it("没有 window 时 hasLocalStorage 为 false，读写都安全降级", () => {
    removeWindow();
    expect(hasLocalStorage()).toBe(false);
    expect(readStore()).toEqual(EMPTY_JOURNAL_STORE);
    expect(writeStore(sampleStore)).toBe("unavailable");
    expect(clearStore()).toBeUndefined();
    expect(markSeeded()).toBeUndefined();
  });
});
