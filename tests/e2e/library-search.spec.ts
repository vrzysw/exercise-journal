import { expect, test } from "@playwright/test";

/**
 * 三个知识库的检索：条件在 URL 上，服务端过滤，刷新/分享都可用。
 * 只验「能收窄 + 能清除」这一条主路径，字段级匹配交给单测。
 */
test("肌肉库按名称收窄", async ({ page }) => {
  await page.goto("/muscles?q=%E8%83%8C%E9%98%94");
  await expect(page.locator("[data-search-form] input[name=q]")).toHaveValue("背阔");
  await expect(page.getByRole("heading", { name: "背阔肌" })).toBeVisible();
  await expect(page.locator("a[href^='/muscles/']").filter({ hasText: "背阔肌" })).toHaveCount(1);
});

test("器械库按名称收窄，且保留筛选条件", async ({ page }) => {
  await page.goto("/equipment?q=%E6%9D%A0%E9%93%83&resistance=free-weight");
  await expect(page.getByRole("heading", { name: "杠铃", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "杠铃片" })).toBeVisible();
  // 清掉关键词时，阻力筛选还在
  await page.getByRole("link", { name: "清除", exact: true }).click();
  await expect(page).toHaveURL(/resistance=free-weight/);
  await expect(page).not.toHaveURL(/q=/);
});

test("用餐按名称收窄食物", async ({ page }) => {
  await page.goto("/nutrition?q=%E9%B8%A1%E8%83%B8");
  await expect(page.locator("[data-search-form] input[name=q]")).toHaveValue("鸡胸");
  const grid = page.locator("[data-food-grid]");
  await expect(grid).toBeVisible();
  await expect(grid.getByText("鸡胸", { exact: false }).first()).toBeVisible();
});
