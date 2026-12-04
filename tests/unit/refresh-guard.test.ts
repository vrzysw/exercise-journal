import { describe, expect, it, vi } from "vitest";

import {
  classifyRefreshFailure,
  createSingleFlight,
  isSessionExpired,
} from "@/lib/auth/refresh-guard";

const NOW = Date.parse("2026-12-02T00:00:00.000Z");
const NOW_SEC = Math.floor(NOW / 1000);

describe("会话过期判定（M7-3）", () => {
  it("没有 expires_at 不猜过期（老会话/本地模式）", () => {
    expect(isSessionExpired(null, NOW)).toBe(false);
    expect(isSessionExpired({}, NOW)).toBe(false);
  });

  it("还早就不算过期；卡在 30 秒余量内算过期", () => {
    expect(isSessionExpired({ expires_at: NOW_SEC + 120 }, NOW)).toBe(false);
    expect(isSessionExpired({ expires_at: NOW_SEC + 10 }, NOW)).toBe(true);
    expect(isSessionExpired({ expires_at: NOW_SEC - 1 }, NOW)).toBe(true);
  });
});

describe("刷新失败的分类（M7-3）", () => {
  it("没有错误就是 ok", () => {
    expect(classifyRefreshFailure(null)).toBe("ok");
    expect(classifyRefreshFailure(undefined)).toBe("ok");
  });

  it("网络类错误 → offline：继续远端 + 队列，别踢人", () => {
    expect(classifyRefreshFailure({ message: "Failed to fetch" })).toBe("offline");
    expect(classifyRefreshFailure({ name: "AbortError" })).toBe("offline");
    expect(classifyRefreshFailure({ message: "", status: 0 })).toBe("offline");
  });

  it("refresh token 被拒 → expired：提示重新登录，不静默切本机", () => {
    expect(classifyRefreshFailure({ message: "Invalid Refresh Token: Refresh Token Not Found" })).toBe("expired");
    expect(classifyRefreshFailure({ message: "Token has expired" })).toBe("expired");
    expect(classifyRefreshFailure({ message: "boom", status: 400 })).toBe("expired");
    expect(classifyRefreshFailure({ message: "boom", status: 403 })).toBe("expired");
  });

  it("认不出来 → unknown（按需重新登录处理，不悄悄降级）", () => {
    expect(classifyRefreshFailure({ message: "weird", status: 500 })).toBe("unknown");
  });
});

describe("刷新单飞（M7-3）", () => {
  it("三个并发只发一次；结束后下一次重新发", async () => {
    const fn = vi.fn(async () => {
      await Promise.resolve();
      return "ok";
    });
    const run = createSingleFlight(fn);

    const [a, b, c] = await Promise.all([run(), run(), run()]);
    expect([a, b, c]).toEqual(["ok", "ok", "ok"]);
    expect(fn).toHaveBeenCalledTimes(1);

    await run();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("失败也释放闸门，别把会话永久锁在失败状态", async () => {
    const fn = vi.fn(async () => {
      throw new Error("nope");
    });
    const run = createSingleFlight(fn);

    await expect(run()).rejects.toThrow("nope");
    await expect(run()).rejects.toThrow("nope");
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
