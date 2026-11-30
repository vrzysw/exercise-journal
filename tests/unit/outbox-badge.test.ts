import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 「待同步 n 条」角标的读取路径（M4-3 补丁）。
 *
 * 为什么单独测这一层：角标曾经只读 `sync-engine` 的状态，而引擎**只在云端模式启动**。
 * 结果是「登录时入队的操作，退出登录后在页头消失」——队列还在，界面说 0 条。
 * 现在角标直接订阅队列存储，这个测试钉的就是这条：**不管引擎在不在，条数都要真实**。
 */

class FakeWindow {
  readonly listeners = new Map<string, Set<(event: unknown) => void>>();
  localStorage: FakeLocalStorage;

  constructor(storage: FakeLocalStorage) {
    this.localStorage = storage;
  }

  addEventListener(type: string, handler: (event: unknown) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(handler);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, handler: (event: unknown) => void): void {
    this.listeners.get(type)?.delete(handler);
  }

  dispatchEvent(event: { type?: string; key?: string | null }): void {
    const type = event.type ?? "";
    for (const handler of this.listeners.get(type) ?? []) handler(event);
  }

  count(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

class FakeLocalStorage {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const OUTBOX_KEY = "exercise.outbox.v1";

function operation(id: string) {
  return {
    id,
    kind: "workout.create" as const,
    targetId: `w-${id}`,
    payload: { log: { id: `w-${id}` } },
    at: "2026-11-28T10:00:00.000Z",
    attempts: 0,
    nextAttemptAt: 0,
    lastError: null,
    status: "pending" as const,
    failedAt: null,
  };
}

let fakeWindow: FakeWindow;
let fakeStorage: FakeLocalStorage;

async function load() {
  vi.resetModules();
  return import("@/data/sync/outbox-runner");
}

describe("待同步条数（角标的数据源）", () => {
  beforeEach(() => {
    fakeStorage = new FakeLocalStorage();
    fakeWindow = new FakeWindow(fakeStorage);
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("localStorage", fakeStorage);
  });

  it("队列里有几条就说几条", async () => {
    const runner = await load();
    expect(runner.outboxPendingCount()).toBe(0);

    fakeStorage.setItem(OUTBOX_KEY, JSON.stringify({ operations: [operation("a"), operation("b")] }));
    expect(runner.outboxPendingCount()).toBe(2);
  });

  it("坏 JSON 不炸，按 0 条算", async () => {
    const runner = await load();
    fakeStorage.setItem(OUTBOX_KEY, "{ 这不是 JSON");
    expect(runner.outboxPendingCount()).toBe(0);
  });

  it("订阅后队列一变就通知，取消订阅后不再通知", async () => {
    const runner = await load();
    const listener = vi.fn();
    const unsubscribe = runner.subscribeOutboxCount(listener);

    // 入队会派发 outbox:changed
    fakeStorage.setItem(OUTBOX_KEY, JSON.stringify({ operations: [operation("c")] }));
    runner.enqueue(operation("d"));
    expect(listener).toHaveBeenCalledTimes(1);

    // 别的标签页改了存储
    fakeWindow.dispatchEvent({ type: "storage", key: OUTBOX_KEY });
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(fakeWindow.count("outbox:changed")).toBe(0);
    expect(fakeWindow.count("storage")).toBe(0);
  });

  it("失败项不算「待同步」，但算总条数与失败数（角标两个 chip 的数据源）", async () => {
    const runner = await load();
    const dead = { ...operation("dead"), status: "failed" as const, failedAt: "2026-11-30T01:00:00.000Z" };
    fakeStorage.setItem(OUTBOX_KEY, JSON.stringify({ operations: [operation("ok"), dead] }));

    expect(runner.outboxPendingCount()).toBe(1);
    expect(runner.outboxFailureCount()).toBe(1);
    // 容量闸看总条数：失败项不清也会占配额，不能让它悄悄吃满
    expect(runner.outboxOperationCount()).toBe(2);
  });
});
