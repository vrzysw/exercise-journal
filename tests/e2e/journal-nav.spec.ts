import { expect, test } from "@playwright/test";

/**
 * 日志二级导航：2026-12-09 从 7 个 tab 收到 5 个。
 *
 * 断言三件事：
 *  ① 一级 tab 恰好 5 个，「计划」「数据」不再各占一格；
 *  ② 训练页有「训练记录 | 训练计划」小切换，点「训练计划」真的进入计划页且高亮跟随；
 *  ③ 数据与备份改成概览页底部的低频入口。
 */

test("日志导航收到 5 个 tab，「计划 / 数据」不再占据一级", async ({ page }) => {
  await page.goto("/journal");
  const tabs = page.locator("[data-journal-tab]");
  await expect(tabs).toHaveCount(5);
  await expect(page.locator('[data-journal-tab="overview"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator('[data-journal-tab="routine"]')).toHaveCount(0);
  await expect(page.locator('[data-journal-tab="data"]')).toHaveCount(0);
});

test("训练页的小切换：计划并进训练入口，高亮跟着走", async ({ page }) => {
  await page.goto("/journal/workout");
  await expect(page.locator('[data-journal-tab="workout"]')).toHaveAttribute("aria-current", "page");

  const swap = page.locator("[data-workout-switch]");
  await expect(swap.getByRole("link", { name: "训练记录" })).toHaveAttribute("aria-current", "true");
  await swap.getByRole("link", { name: "训练计划" }).click();

  await expect(page).toHaveURL(/\/journal\/routines/);
  await expect(swap.getByRole("link", { name: "训练计划" })).toHaveAttribute("aria-current", "true");
  await expect(page.locator('[data-journal-tab="workout"]')).toHaveAttribute("aria-current", "page");
});

test("概览页底部有「数据与备份」低频入口", async ({ page }) => {
  await page.goto("/journal");
  const link = page.getByRole("link", { name: "数据与备份" });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/journal\/data/);
});
