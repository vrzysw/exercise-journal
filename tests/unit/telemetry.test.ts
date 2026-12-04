import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MAX_ERRORS,
  MAX_SPANS,
  aggregate,
  inferRows,
  isTelemetryEnabled,
  recordError,
  resetTelemetry,
  setTelemetryEnabled,
  snapshotTelemetry,
  subscribeTelemetry,
  timed,
  type SpanKind,
} from "@/lib/telemetry";

let fakeNow = 0;
let fakeDate = 1_700_000_000_000;

beforeEach(() => {
  resetTelemetry();
  setTelemetryEnabled(true);
  fakeNow = 0;
  fakeDate = 1_700_000_000_000;
  vi.stubGlobal("performance", { now: () => fakeNow });
  vi.spyOn(Date, "now").mockImplementation(() => fakeDate);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetTelemetry();
  setTelemetryEnabled(true);
});

async function span(kind: SpanKind, label: string, durationMs: number, rows?: number) {
  fakeNow = 0;
  return timed(kind, label, async () => {
    fakeNow = durationMs;
    return rows === undefined ? undefined : Array.from({ length: rows }, (_, i) => i);
  });
}

describe("telemetry 内核", () => {
  it("默认开启，env=off 时才关", () => {
    expect(isTelemetryEnabled()).toBe(true);
    setTelemetryEnabled(false);
    expect(isTelemetryEnabled()).toBe(false);
  });

  it("成功时记一条 span：kind / label / 取整毫秒 / rows", async () => {
    fakeNow = 0;
    const result = await timed("read", "remote.listWorkouts", async () => {
      fakeNow = 42.6;
      return [1, 2, 3];
    });

    expect(result).toEqual([1, 2, 3]);
    const [recorded] = snapshotTelemetry().spans;
    expect(recorded).toMatchObject({ kind: "read", label: "remote.listWorkouts", ms: 43, ok: true, rows: 3 });
  });

  it("失败时 ok=false，并原样抛出同一个错误对象", async () => {
    const boom = new Error("网络断了");
    await expect(timed("write", "remote.createWorkout", async () => Promise.reject(boom))).rejects.toBe(boom);

    const snapshot = snapshotTelemetry();
    expect(snapshot.spans[0]).toMatchObject({ ok: false, label: "remote.createWorkout" });
    expect(snapshot.errors[0]).toMatchObject({ label: "remote.createWorkout", message: "网络断了", kind: "write" });
  });

  it("错误对象上的 code / status / hint 会被带出来（M5-3 要用）", async () => {
    const error = Object.assign(new Error("JWT expired"), { code: "PGRST301", status: 401 });
    await expect(timed("read", "remote.listBodyMetrics", async () => Promise.reject(error))).rejects.toThrow("JWT");

    expect(snapshotTelemetry().errors[0]).toMatchObject({ code: "PGRST301", status: 401 });
  });

  it("span 环缓冲只留最近 200 条", async () => {
    for (let i = 0; i < MAX_SPANS + 5; i += 1) {
      await span("read", "remote.listDietEntries", 1);
    }
    const { spans } = snapshotTelemetry();
    expect(spans).toHaveLength(MAX_SPANS);
    expect(spans[0]?.seq).toBe(6);
    expect(spans[spans.length - 1]?.seq).toBe(MAX_SPANS + 5);
  });

  it("错误缓冲独立，不会被成功的 span 挤掉", async () => {
    for (let i = 0; i < 10; i += 1) {
      recordError({ label: `where-${i}`, message: `boom-${i}` });
    }
    for (let i = 0; i < 30; i += 1) {
      await span("read", "remote.listWorkouts", 1);
    }
    expect(snapshotTelemetry().errors).toHaveLength(10);
    expect(snapshotTelemetry().spans).toHaveLength(30);
  });

  it("错误缓冲满了只留最近 50 条", () => {
    for (let i = 0; i < MAX_ERRORS + 8; i += 1) {
      recordError({ label: `where-${i}`, message: `boom-${i}` });
    }
    const { errors } = snapshotTelemetry();
    expect(errors).toHaveLength(MAX_ERRORS);
    expect(errors[0]?.label).toBe("where-8");
  });

  it("10 秒内同 label + 同 message 只记一条并计数", () => {
    recordError({ label: "remote.updateWorkout", message: "冲突" });
    fakeDate += 5_000;
    recordError({ label: "remote.updateWorkout", message: "冲突" });

    let { errors } = snapshotTelemetry();
    expect(errors).toHaveLength(1);
    expect(errors[0]?.count).toBe(2);

    fakeDate += 10_001;
    recordError({ label: "remote.updateWorkout", message: "冲突" });
    errors = snapshotTelemetry().errors;
    expect(errors).toHaveLength(2);
    expect(errors[1]?.count).toBe(1);
  });

  it("不同 label 即便同一条错误也分开记", () => {
    recordError({ label: "a", message: "offline" });
    recordError({ label: "b", message: "offline" });
    expect(snapshotTelemetry().errors).toHaveLength(2);
  });

  it("stack 截断到 2000 字符", () => {
    const error = Object.assign(new Error("长栈"), { stack: "x".repeat(5000) });
    recordError({ label: "app/error", error });
    expect(snapshotTelemetry().errors[0]?.stack).toHaveLength(2000);
  });

  it("聚合按 kind + label 分组，p50 / p95 / max 取整", async () => {
    for (const ms of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
      fakeNow = 0;
      await timed("read", "remote.listWorkouts", async () => {
        fakeNow = ms;
        return [];
      });
    }
    const [row] = aggregate();
    expect(row).toMatchObject({ kind: "read", label: "remote.listWorkouts", count: 10, p50: 50, p95: 100, max: 100 });
  });

  it("聚合的 errorRate 是 0–1 的小数（保留三位）", async () => {
    await span("read", "remote.listBodyMetrics", 5);
    await span("read", "remote.listBodyMetrics", 6);
    await span("read", "remote.listBodyMetrics", 7);
    await expect(timed("read", "remote.listBodyMetrics", async () => Promise.reject(new Error("x")))).rejects.toThrow();

    const [row] = aggregate();
    expect(row?.count).toBe(4);
    expect(row?.errors).toBe(1);
    expect(row?.errorRate).toBe(0.25);
  });

  it("慢阈值：读 800 / 写 1500 / 鉴权 1000，边界值算慢", async () => {
    await span("read", "read.799", 799);
    await span("read", "read.800", 800);
    await span("write", "write.1499", 1499);
    await span("write", "write.1500", 1500);
    await span("auth", "auth.999", 999);
    await span("auth", "auth.1000", 1000);

    const byLabel = new Map(snapshotTelemetry().spans.map((item) => [item.label, item.slow]));
    expect(byLabel.get("read.799")).toBe(false);
    expect(byLabel.get("read.800")).toBe(true);
    expect(byLabel.get("write.1499")).toBe(false);
    expect(byLabel.get("write.1500")).toBe(true);
    expect(byLabel.get("auth.999")).toBe(false);
    expect(byLabel.get("auth.1000")).toBe(true);
  });

  it("关闭后：不记 span、不记错误，但函数照常执行且返回值不变", async () => {
    setTelemetryEnabled(false);
    const result = await timed("read", "remote.listWorkouts", async () => [1, 2]);
    recordError({ label: "x", message: "y" });

    expect(result).toEqual([1, 2]);
    expect(snapshotTelemetry().spans).toHaveLength(0);
    expect(snapshotTelemetry().errors).toHaveLength(0);
  });

  it("关闭时失败也照常抛", async () => {
    setTelemetryEnabled(false);
    const boom = new Error("still throws");
    await expect(timed("write", "w", async () => Promise.reject(boom))).rejects.toBe(boom);
  });

  it("订阅者在记账后被通知，退订后不再收到", async () => {
    const listener = vi.fn();
    const off = subscribeTelemetry(listener);
    await span("read", "remote.listWorkouts", 1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]?.spans).toHaveLength(1);

    off();
    await span("read", "remote.listWorkouts", 1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("订阅者自己抛错不会影响 timed 的返回值", async () => {
    subscribeTelemetry(() => {
      throw new Error("listener boom");
    });
    await expect(span("read", "remote.listWorkouts", 1)).resolves.toBeUndefined();
  });

  it("reset 清空缓冲与聚合，快照重新计数", async () => {
    await span("read", "remote.listWorkouts", 1);
    recordError({ label: "x", message: "y" });
    resetTelemetry();

    const snapshot = snapshotTelemetry();
    expect(snapshot.spans).toHaveLength(0);
    expect(snapshot.errors).toHaveLength(0);
    expect(snapshot.aggregates).toHaveLength(0);

    await span("read", "remote.listWorkouts", 1);
    expect(snapshotTelemetry().spans[0]?.seq).toBe(1);
  });

  it("快照在无新记录时保持同一引用，记账后换新", async () => {
    const first = snapshotTelemetry();
    expect(snapshotTelemetry()).toBe(first);
    await span("read", "remote.listWorkouts", 1);
    expect(snapshotTelemetry()).not.toBe(first);
  });

  it("inferRows：数组取长度、对象记 1、void 不记", () => {
    expect(inferRows([1, 2, 3])).toBe(3);
    expect(inferRows({ id: "x" })).toBe(1);
    expect(inferRows(undefined)).toBeUndefined();
    expect(inferRows(null)).toBeUndefined();
    expect(inferRows("text")).toBeUndefined();
  });
});
