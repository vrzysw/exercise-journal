import { describe, expect, it } from "vitest";

import { SENTRY_LOADER_ENV, sentryInitSnippet, sentryLoaderUrl } from "@/lib/sentry";

describe("Sentry Loader 的开关（M5-6）", () => {
  it("没配就返回 null（不注入一个字节）", () => {
    expect(sentryLoaderUrl({})).toBeNull();
    expect(sentryLoaderUrl({ [SENTRY_LOADER_ENV]: "   " })).toBeNull();
  });

  it("只认 https：http/相对路径/垃圾串一律当没配", () => {
    expect(sentryLoaderUrl({ [SENTRY_LOADER_ENV]: "http://js.sentry-cdn.com/x.min.js" })).toBeNull();
    expect(sentryLoaderUrl({ [SENTRY_LOADER_ENV]: "/sentry.min.js" })).toBeNull();
    expect(sentryLoaderUrl({ [SENTRY_LOADER_ENV]: "not a url" })).toBeNull();
  });

  it("配对了就原样返回（规范化后的 URL）", () => {
    const url = sentryLoaderUrl({
      [SENTRY_LOADER_ENV]: "https://js.sentry-cdn.com/abc123.min.js",
    });
    expect(url).toBe("https://js.sentry-cdn.com/abc123.min.js");
  });

  it("init 片段带脱敏与「不采性能样本」两条硬约束", () => {
    const snippet = sentryInitSnippet();
    expect(snippet).toContain("window.sentryOnLoad");
    expect(snippet).toContain("tracesSampleRate:0");
    expect(snippet).toContain("sendDefaultPii:false");
    expect(snippet).toContain("delete e.user");
    expect(snippet).toContain("delete e.request.cookies");
    expect(snippet).toContain("split('?')[0]");
    expect(snippet).toContain("access_token");
    expect(snippet).toContain("refresh_token");
    // 命中会话字样时整条丢弃，而不是「尽量脱敏后照发」
    expect(snippet).toContain("return null");
  });
});
