import { describe, expect, it } from "vitest";

import {
  TransportFailure,
  describeError,
  isTransportFailure,
} from "@/data/sync/transport-error";

/**
 * 这些断言来自 2026-11-29 的一次**真实断网演练**：
 * 用户断网点保存，界面弹出「保存训练记录失败（[object Object]）」，
 * 而记录既没进离线队列、也没落本机。
 *
 * 根因有两层：
 *  ① `String(那个对象)` 就是 "[object Object]" —— 原因被丢掉了；
 *  ② 包装之后，队列认不出「这是网络断了」，于是既不入队也不落盘。
 */

describe("describeError：永远不返回 [object Object]", () => {
  it("字符串原样返回（首尾空格去掉）", () => {
    expect(describeError("  boom  ")).toBe("boom");
  });

  it("Error 取 message", () => {
    expect(describeError(new TypeError("Failed to fetch"))).toBe("Failed to fetch");
  });

  it("只有 name 的 Error 取 name", () => {
    const err = new Error("");
    err.name = "AuthRetryableFetchError";
    expect(describeError(err)).toBe("AuthRetryableFetchError");
  });

  it("PostgREST 风格对象取 message", () => {
    expect(describeError({ message: "permission denied", code: "42501" })).toBe("permission denied");
  });

  it("空 message 只有 code 时把 code 说出来（比「未知错误」有用）", () => {
    expect(describeError({ message: "", code: "42501" })).toBe("错误码 42501");
  });

  it("只有 status 时说 HTTP 状态", () => {
    expect(describeError({ status: 503 })).toBe("HTTP 503");
  });

  it("完全空的对象不产出 [object Object]", () => {
    const text = describeError({});
    expect(text).toBe("未知错误");
    expect(text).not.toContain("[object Object]");
  });

  it("循环引用也不崩", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(describeError(cyclic)).toBe("未知错误");
  });

  it("null / undefined 不崩", () => {
    expect(describeError(null)).toBe("未知错误");
    expect(describeError(undefined)).toBe("未知错误");
  });
});

describe("isTransportFailure：分得清「网络断了」和「服务端拒绝」", () => {
  it("自己抛的 TransportFailure 认", () => {
    expect(isTransportFailure(new TransportFailure("失败"))).toBe(true);
  });

  it("TypeError: Failed to fetch 认", () => {
    expect(isTransportFailure(new TypeError("Failed to fetch"))).toBe(true);
  });

  it("AbortError 认（浏览器取消请求）", () => {
    const err = new Error("aborted");
    err.name = "AbortError";
    expect(isTransportFailure(err)).toBe(true);
  });

  it("status 0 认", () => {
    expect(isTransportFailure({ status: 0, message: "" })).toBe(true);
  });

  it("**凭空的 PostgREST 外壳（code 为空、无 status）认**——这就是断网时的真实形状", () => {
    expect(isTransportFailure({ message: "", details: "", hint: "", code: "" })).toBe(true);
  });

  it("有真实错误码的 PostgREST 错误不认（那是服务端明确拒绝，重放没用）", () => {
    expect(isTransportFailure({ message: "permission denied", code: "42501" })).toBe(false);
  });

  it("401 那类也不认（有 status 或 code）", () => {
    expect(isTransportFailure({ message: "JWT expired", code: "PGRST301", status: 401 })).toBe(false);
  });

  it("cause 里裹着的网络错误也认", () => {
    const wrapped = new Error("保存训练记录失败", { cause: new TypeError("Failed to fetch") });
    expect(isTransportFailure(wrapped)).toBe(true);
  });

  it("普通业务 Error 不认", () => {
    expect(isTransportFailure(new Error("至少记一组再保存。"))).toBe(false);
  });

  it("字符串里的关键词也认", () => {
    expect(isTransportFailure("TypeError: network error")).toBe(true);
    expect(isTransportFailure("随便什么")).toBe(false);
  });
});
