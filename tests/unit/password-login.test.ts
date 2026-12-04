import { describe, expect, it } from "vitest";

import { describePasswordError, MIN_PASSWORD_LENGTH, validatePasswordPair } from "@/features/account/login-messages";

describe("登录密码（M7-2）", () => {
  it("两次不一致 / 太短，本地就拦住，不发请求", () => {
    expect(validatePasswordPair("12345678", "12345679")).toContain("不一致");
    expect(validatePasswordPair("short", "short")).toContain("至少 8 位");
  });

  it("刚好 8 位且一致就放行", () => {
    expect(validatePasswordPair("12345678", "12345678")).toBeNull();
    expect(MIN_PASSWORD_LENGTH).toBe(8);
  });

  it("密码错误的三种人话：限流 / 太弱 / 不匹配", () => {
    expect(describePasswordError("Too Many Requests", 429)).toContain("限流");
    expect(describePasswordError("Password should be at least 8 characters")).toContain("至少 8 位");
    expect(describePasswordError("Invalid login credentials")).toContain("邮箱或密码不对");
  });

  it("未验证邮箱给下一步，而不是干瞪眼", () => {
    expect(describePasswordError("Email not confirmed")).toContain("验证码登录");
  });

  it("不认识的错误带原文", () => {
    expect(describePasswordError("boom")).toContain("boom");
    expect(describePasswordError("")).toContain("重试");
  });
});
