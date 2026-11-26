import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BACKUP_STORAGE_KEY,
  JOURNAL_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  backupInfo,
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
    // 读到的永远是当前形状（M2-5 起 v2），不是文件里写的那个数字
    expect(back.version).toBe(2);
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

describe("journal-storage：v1 → v2 迁移（M2-5）", () => {
  const legacyStore = {
    version: 1,
    workouts: sampleStore.workouts,
    dietEntries: {},
    bodyMetrics: {},
    // v1 没有 routines 这一栏，这是刻意的：迁移要能把它补成 {}
  };

  it("旧 key 里的数据读一次就搬进 v2，旧 key 被删掉，原文进备份", () => {
    fake.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacyStore));

    const back = readStore();
    expect(back.workouts["w-1"].sessionName).toBe("下肢 · 蹲");
    expect(back.version).toBe(2);
    expect(back.routines).toEqual({});

    expect(fake.getItem(LEGACY_STORAGE_KEY)).toBeNull();
    expect(fake.getItem(JOURNAL_STORAGE_KEY)).not.toBeNull();
    expect(fake.getItem(BACKUP_STORAGE_KEY)).toContain("下肢 · 蹲");
    expect(backupInfo().exists).toBe(true);
  });

  it("迁移是幂等的：第二次读不会再搬一遍", () => {
    fake.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacyStore));
    readStore();
    const backupAt = fake.getItem("exercise.journal.v1.backupAt");
    readStore();
    expect(fake.getItem("exercise.journal.v1.backupAt")).toBe(backupAt);
    expect(backupInfo().exists).toBe(true);
  });

  it("已经有 v2 数据时，旧 key 不覆盖它（那是用户后来写的新数据）", () => {
    fake.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(sampleStore));
    fake.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ ...legacyStore, workouts: { "w-old": { ...sampleStore.workouts["w-1"], id: "w-old", sessionName: "旧的" } } }),
    );

    const back = readStore();
    expect(back.workouts["w-1"]).toBeDefined();
    expect(back.workouts["w-old"]).toBeUndefined();
  });

  it("旧 key 是坏 JSON 时：不抛错、原文照样进备份、v2 仍是空库", () => {
    fake.setItem(LEGACY_STORAGE_KEY, "{ 这不是 JSON");

    expect(() => readStore()).not.toThrow();
    expect(readStore()).toEqual(EMPTY_JOURNAL_STORE);
    expect(fake.getItem(BACKUP_STORAGE_KEY)).toBe("{ 这不是 JSON");
    expect(backupInfo().exists).toBe(true);
  });

  it("备份过了 7 天自动清掉（不留在浏览器里跟新数据抢主权）", () => {
    const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    fake.setItem(BACKUP_STORAGE_KEY, "{}");
    fake.setItem("exercise.journal.v1.backupAt", old);

    readStore();

    expect(backupInfo().exists).toBe(false);
    expect(fake.getItem(BACKUP_STORAGE_KEY)).toBeNull();
  });

  it("备份还在 7 天内就不动它", () => {
    const recent = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    fake.setItem(BACKUP_STORAGE_KEY, "{}");
    fake.setItem("exercise.journal.v1.backupAt", recent);

    readStore();

    expect(backupInfo().exists).toBe(true);
  });
});
