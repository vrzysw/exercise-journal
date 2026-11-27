import { describe, expect, it } from "vitest";

import { describeJournalMode } from "@/features/account/journal-mode";

/**
 * 「当前数据在哪」的一句话说明（M3-4）。
 * 它出现在账号位与数据页上，所以措辞比逻辑更重要：本地要说清"只在这台浏览器"。
 */
describe("模式文案", () => {
  it("云端模式带上邮箱", () => {
    expect(describeJournalMode("remote", "a@example.com")).toBe("云端模式 · a@example.com");
  });

  it("云端模式但拿不到邮箱时不说「云端模式 · null」", () => {
    expect(describeJournalMode("remote", null)).toBe("云端模式");
  });

  it("本机模式说本机，不冒充云端", () => {
    expect(describeJournalMode("local", null)).toBe("本机模式");
  });
});
