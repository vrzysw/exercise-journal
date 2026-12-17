import { expect, test } from "@playwright/test";

/**
 * 食物库「按营养素反查」（M-食物反查 / docs/17 #17）。
 *
 * 断言三件事：
 *  ① 条件通过 URL 生效，并且页面明确写出「当前条件」——用户得知道自己在看什么；
 *  ② 结果真的变少，且低蛋白的条目被挡掉（否则等于没筛）；
 *  ③ 表单提交后地址栏带条件（可分享、可后退）。
 */

test("按「蛋白 ≥ 25g、热量 ≤ 200kcal」反查：条件生效且结果变少", async ({ page }) => {
  const totalOf = async () =>
    Number(await page.locator("[data-food-total]").first().getAttribute("data-food-total"));

  await page.goto("/nutrition");
  expect(await totalOf()).toBe(200);
  // 首屏固定 24 条（200 条全渲染会让切页卡顿），其余靠「再看 24 条」
  expect(await page.locator("[data-food-grid] article").count()).toBe(24);
  await expect(page.getByRole("button", { name: /再看 24 条/ })).toBeVisible();
  // 点「再看」只原地展开：卡片变多，但页面不回顶（2026-12-17）
  const more = page.getByRole("button", { name: /再看 24 条/ });
  await more.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(500);
  const firstBefore = await page.locator("[data-food-grid] > *").count();
  await more.click();
  await expect(page.locator("[data-food-grid] > *")).toHaveCount(firstBefore + 24);
  const after = await page.evaluate(() => window.scrollY);
  expect(after).toBeGreaterThan(500);
  expect(Math.abs(after - before)).toBeLessThan(50);

  await page.goto("/nutrition?minProtein=25&maxKcal=200");
  await expect(page.locator("[data-macro-active]")).toContainText("蛋白 ≥ 25g");
  await expect(page.locator("[data-macro-active]")).toContainText("热量 ≤ 200kcal");

  const filtered = await totalOf();
  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThan(200);

  // 橄榄油是纯脂肪（蛋白 0g），任何「蛋白 ≥ 25g」的查询都不该出现它
  await expect(page.locator("[data-food-grid]").getByText("橄榄油", { exact: false })).toHaveCount(0);
});

test("在页面上填条件并提交：地址栏带上参数，刷新后条件还在", async ({ page }) => {
  await page.goto("/nutrition");
  const form = page.locator("[data-macro-filter]");
  await form.getByLabel(/蛋白/).fill("20");
  await form.getByRole("button", { name: "按这个条件反查" }).click();

  await expect(page).toHaveURL(/minProtein=20/);
  await expect(page.locator("[data-macro-active]")).toContainText("蛋白 ≥ 20g");

  await page.reload();
  await expect(page.locator("#minProtein")).toHaveValue("20");
  await expect(page.locator("[data-macro-active]")).toContainText("蛋白 ≥ 20g");
});
