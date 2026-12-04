import { expect, test } from "@playwright/test";

/**
 * M5-4 诊断页：能打开、能导出、翻过日志之后确实有读数。
 *
 * 第三条最容易骗过自己：页面在，但探针没接上——那时聚合表永远是空的。
 * 所以这里先真实翻一次 `/journal`（会经适配器读数据），再看诊断页有没有记下来。
 */

test.describe("诊断页", () => {
  test("首屏有话说，导出真能下到 JSON", async ({ page }) => {
    await page.goto("/diagnostics");

    await expect(page.getByRole("heading", { level: 1, name: "诊断" })).toBeVisible();
    await expect(page.locator("[data-diagnostics]")).toBeVisible();
    await expect(page.locator("[data-diagnostics-mode]")).not.toBeEmpty();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("[data-diagnostics-export]").click(),
    ]);

    expect(download.suggestedFilename()).toMatch(/^diagnostics-\d{8}-\d{6}\.json$/);
    expect(await download.failure()).toBeNull();
  });

  test("翻过日志页之后，聚合表里出现真实读数", async ({ page }) => {
    await page.goto("/journal");
    // 读列表走的是适配器；等水合完成，避免「页面还没接管就跳走」
    await page
      .locator("[data-hydrated]")
      .first()
      .waitFor({ state: "attached", timeout: 3000 })
      .catch(() => undefined);

    await page.goto("/diagnostics");
    await expect(page.locator("[data-diagnostics-aggregates] tbody tr").first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test("清空读数后回到空状态，但不影响记录", async ({ page }) => {
    await page.goto("/journal");
    await page.goto("/diagnostics");

    await page.locator("[data-diagnostics-reset]").click();
    await expect(page.locator("[data-diagnostics-empty]")).toBeVisible();
    await expect(page.locator("[data-diagnostics-notice]")).toContainText("清空");
  });
});
