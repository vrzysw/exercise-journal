import { expect, test } from "@playwright/test";

/**
 * M2-6 的端到端验收：
 * ① 首页日志卡上的「今日状态」是从真实记录现算的（空库说不出来，记完就变）；
 * ② 详情页「加入日历」真的产出一个能被日历读的 .ics，且内容是这一次训练。
 *
 * 用真浏览器 + 真下载：数据在 localStorage 里，只有真页面能证明它连得起来。
 */

const SESSION = "M2-6 状态与日历";

test("首页今日状态：空库不编数，记一笔后立刻变成「今天已经练过」", async ({ page }) => {
  await page.goto("/");
  const status = page.locator("[data-journal-status]");
  await expect(status).toHaveAttribute("data-journal-status", "ready");
  await expect(status).toContainText("还没有记录");

  // 记一笔（今天的日期是表单默认值）
  await page.goto("/journal/new");
  await page.getByPlaceholder("下肢 · 蹲").fill(SESSION);
  await page.getByRole("button", { name: /保存这次训练/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SESSION);

  // 回首页：派生状态应该已经更新
  await page.goto("/");
  await expect(status).toHaveAttribute("data-journal-status", "ready");
  await expect(status).toContainText("今天已经练过");
  await expect(status).toContainText("本周 1 次");
});

test("详情页「加入日历」：下载的 .ics 是这一次训练的全天事件", async ({ page }) => {
  await page.goto("/journal/new");
  await page.getByPlaceholder("下肢 · 蹲").fill(SESSION);
  await page.getByLabel("重量 kg").first().fill("60");
  await page.getByRole("button", { name: /保存这次训练/ }).click();
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText(SESSION);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("[data-ics-download]").click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^训练-\d{4}-\d{2}-\d{2}\.ics$/);

  const path = await download.path();
  expect(path, "下载应该真的落盘").toBeTruthy();
  const raw = await (await import("node:fs/promises")).readFile(path as string, "utf8");
  // iCalendar 会把长行折行（续行以一个空格开头），断言内容前先按 RFC 5545 展开
  const text = raw.replace(/\r\n[ \t]/g, "");

  expect(text.startsWith("BEGIN:VCALENDAR")).toBe(true);
  expect(text).toContain("VERSION:2.0");
  expect(text).toContain("BEGIN:VEVENT");
  expect(text).toMatch(/DTSTART;VALUE=DATE:\d{8}/);
  expect(text).toContain(`SUMMARY:${SESSION}`);
  expect(text).toContain("60 kg");
  expect(text).toContain("非医疗建议");
  expect(raw.endsWith("\r\n")).toBe(true);
  // 折行后每一条物理行都必须 ≤75 字节，否则某些日历客户端会截断
  for (const line of raw.split("\r\n")) {
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  }
});
