import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasErrorSink, reportError, type ErrorPayload } from "@/lib/report";

/**
 * M0-3：上报器不许自己成为第二个错误源。
 * 这里测三件事：形状对、永远不抛、有 sink 就交出去。
 */
const SINK_KEY = "__EXERCISE_ERROR_SINK__";

function clearSink(): void {
  delete (globalThis as unknown as Record<string, unknown>)[SINK_KEY];
}

afterEach(() => {
  clearSink();
  vi.restoreAllMocks();
});

describe("reportError：归一化", () => {
  // 归一化这几条只关心 payload 形状，别让 console.warn 把输出刷脏
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("Error 保留 name / message / stack", () => {
    const payload = reportError(new TypeError("boom"), { where: "unit-test" });
    expect(payload.name).toBe("TypeError");
    expect(payload.message).toBe("boom");
    expect(payload.stack).toBeTruthy();
    expect(payload.where).toBe("unit-test");
    expect(Number.isNaN(Date.parse(payload.at))).toBe(false);
  });

  it("抛字符串也能记", () => {
    expect(reportError("坏了", { where: "x" }).message).toBe("坏了");
  });

  it("抛 null / 抛对象 / 循环引用都不炸，且 message 不是 undefined", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    for (const weird of [null, undefined, circular, 42, Symbol("s")]) {
      const payload = reportError(weird, { where: "weird" });
      expect(typeof payload.message).toBe("string");
      expect(payload.message.length).toBeGreaterThan(0);
    }
  });

  it("digest 原样带上（错误页要靠它对上服务端日志）", () => {
    expect(reportError(new Error("x"), { where: "w", digest: "abc123" }).digest).toBe("abc123");
  });
});

describe("reportError：分发", () => {
  it("没有 sink 时只 console.warn，不抛", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(hasErrorSink()).toBe(false);
    expect(() => reportError(new Error("无 sink"), { where: "unit" })).not.toThrow();
    expect(warn).toHaveBeenCalled();
  });

  it("挂了 sink 就交给 sink，不再往 console 刷", () => {
    const received: ErrorPayload[] = [];
    (globalThis as unknown as Record<string, unknown>)[SINK_KEY] = (p: ErrorPayload) => received.push(p);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(hasErrorSink()).toBe(true);
    reportError(new Error("有 sink"), { where: "unit" });

    expect(received).toHaveLength(1);
    expect(received[0].message).toBe("有 sink");
    expect(warn).not.toHaveBeenCalled();
  });

  it("sink 自己抛错时退回 console.warn，页面的 catch 不会被二次打断", () => {
    (globalThis as unknown as Record<string, unknown>)[SINK_KEY] = () => {
      throw new Error("sink 坏了");
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => reportError(new Error("原错误"), { where: "unit" })).not.toThrow();
    expect(warn).toHaveBeenCalled();
  });
});
