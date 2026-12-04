import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 遥测跨页读数（M5-4 修）：诊断页是独立路由，上一页的 JS 上下文已经没了。
 * 所以每 250ms（或 pagehide）把 spans/errors 写进 sessionStorage，下一张页面接回来。
 *
 * 这里只验「接得上、坏数据不炸、关掉就清干净」，渲染正确性交给 e2e。
 */

const KEY = "exercise.telemetry.v1";

class FakeStorage implements Storage {
  private readonly map = new Map<string, string>();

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

type TelemetryModule = typeof import("@/lib/telemetry");

let storage: FakeStorage;
let pagehide: (() => void) | null;

async function load(): Promise<TelemetryModule> {
  vi.resetModules();
  return import("@/lib/telemetry");
}

beforeEach(() => {
  storage = new FakeStorage();
  pagehide = null;
  vi.stubGlobal("window", {
    addEventListener: (type: string, handler: () => void) => {
      if (type === "pagehide") pagehide = handler;
    },
  });
  vi.stubGlobal("sessionStorage", storage);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("遥测跨页读数（sessionStorage）", () => {
  it("250ms 后自动落盘，重新加载模块能接回读数与聚合", async () => {
    const first = await load();
    await first.timed("read", "remote.listWorkouts", async () => [1, 2, 3]);

    expect(storage.getItem(KEY)).toBeNull();
    vi.advanceTimersByTime(300);
    expect(storage.getItem(KEY)).not.toBeNull();

    const second = await load();
    const snapshot = second.snapshotTelemetry();
    expect(snapshot.spans).toHaveLength(1);
    expect(snapshot.spans[0]?.label).toBe("remote.listWorkouts");
    expect(snapshot.spans[0]?.rows).toBe(3);
    expect(snapshot.aggregates[0]?.count).toBe(1);
  });

  it("pagehide 时立刻落盘（来不及等节流）", async () => {
    const mod = await load();
    await mod.timed("write", "remote.createWorkout", async () => ({ id: "w-1" }));

    expect(pagehide).not.toBeNull();
    pagehide?.();
    expect(storage.getItem(KEY)).toContain("remote.createWorkout");
  });

  it("上一页存了坏数据就当没存过，不白屏", async () => {
    storage.setItem(KEY, "{不是 json");
    const mod = await load();
    expect(mod.snapshotTelemetry().spans).toHaveLength(0);
    expect(mod.snapshotTelemetry().errors).toHaveLength(0);
  });

  it("版本号不认识的旧数据直接忽略", async () => {
    storage.setItem(KEY, JSON.stringify({ v: 2, seq: 9, spans: [{ label: "x" }], errors: [] }));
    const mod = await load();
    expect(mod.snapshotTelemetry().spans).toHaveLength(0);
  });

  it("resetTelemetry 把存储里的读数也清掉", async () => {
    const first = await load();
    await first.timed("read", "remote.listBodyMetrics", async () => []);
    vi.advanceTimersByTime(300);
    expect(storage.getItem(KEY)).not.toBeNull();

    first.resetTelemetry();
    expect(storage.getItem(KEY)).toBeNull();

    const second = await load();
    expect(second.snapshotTelemetry().spans).toHaveLength(0);
  });

  it("关掉探针会清掉已存读数，且不再写新的", async () => {
    const first = await load();
    await first.timed("read", "remote.listRoutines", async () => []);
    vi.advanceTimersByTime(300);
    expect(storage.getItem(KEY)).not.toBeNull();

    first.setTelemetryEnabled(false);
    expect(storage.getItem(KEY)).toBeNull();

    first.recordError({ label: "remote.listRoutines", message: "boom" });
    vi.advanceTimersByTime(300);
    expect(storage.getItem(KEY)).toBeNull();
  });
});
