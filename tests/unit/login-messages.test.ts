import { describe, expect, it } from "vitest";

import { describeVerifyError, isCodeComplete, normalizeCode } from "@/features/account/login-messages";

describe("登录验证码（M7-1）", () => {
  it("粘贴带空格/横线的验证码也能用", () => {
    expect(normalizeCode("123 456")).toBe("123456");
    expect(normalizeCode("123-456")).toBe("123456");
    expect(normalizeCode(" 123456 ")).toBe("123456");
  });

  it("超过 10 位只留前 10 位，非数字直接丢掉", () => {
    expect(normalizeCode("1234567")).toBe("1234567");
    expect(normalizeCode("1234567890123")).toBe("1234567890");
    expect(normalizeCode("ab12cd34")).toBe("1234");
    expect(normalizeCode("")).toBe("");
  });

  it("6–10 位都算填完（Supabase 项目可把 OTP 设成 8 位）", () => {
    expect(isCodeComplete("12345")).toBe(false);
    expect(isCodeComplete("123 456")).toBe(true);
    expect(isCodeComplete("1234 5678")).toBe(true);
  });

  it("过期 / 不对 / 限流，各给一句能照着做的话", () => {
    expect(describeVerifyError("Token has expired", 403)).toContain("过期");
    expect(describeVerifyError("Invalid token", 403)).toContain("不对");
    expect(describeVerifyError("Too Many Requests", 429)).toContain("限流");
    expect(describeVerifyError("rate limit exceeded")).toContain("限流");
  });

  it("不认识的错误也带上原文，不吞成「未知错误」", () => {
    expect(describeVerifyError("something odd")).toContain("something odd");
    expect(describeVerifyError("")).toContain("重试");
  });
});
