import { expect, test } from "@playwright/test";

/**
 * M4-2 的端到端验收：
 * ① 隐私页 / 条款页能开，且关键承诺（不登录只在本机、没有自动备份）真的在页面上；
 * ② 「删除我的全部记录」两步确认后，记录真的没了（不是隐藏）。
 *
 * 云端那一半没法在本地 e2e 里证明（需要真会话），这里只覆盖本机模式；
 * 云端删除的证据是适配器的 clearJournal + RLS（见 docs/14-backend.md §9）。
 */

test("隐私页：说清存哪、谁能看、怎么删", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("隐私说明");
  // 「不登录只存这台浏览器」这一条是整页的地基，缺了就等于没写
  await expect(page.getByText("exercise.journal.v2")).toBeVisible();
  await expect(page.getByText("owner_id = auth.uid()")).toBeVisible();
  await expect(page.getByText("删除我的全部记录")).toBeVisible();
});

test("条款页：明说没有自动备份", async ({ page }) => {
  await page.goto("/terms");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("使用条款");
  await expect(page.getByText("没有自动备份")).toBeVisible();
});

test("删除我的全部记录：两步确认后记录真的没了", async ({ page }) => {
  // 先造一条，确保删之前确实有东西
  await page.goto("/journal/new");
  await page.getByPlaceholder("下肢 · 蹲").fill("M4-2 要删掉的记录");
  await page.getByRole("button", { name: /保存这次训练/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("M4-2 要删掉的记录");

  await page.goto("/journal/data");
  await expect(page.locator('[data-hydrated="true"]')).toBeVisible();

  const button = page.locator("[data-delete-all]");
  await button.click();
  await expect(button).toHaveText(/确认全部删除/); // 第一下只上膛
  await button.click(); // 第二下才真删

  await expect(page.getByRole("status").last()).toContainText("已删除");

  await page.goto("/journal/workout");
  await expect(page.getByText("M4-2 要删掉的记录")).toHaveCount(0);
});
