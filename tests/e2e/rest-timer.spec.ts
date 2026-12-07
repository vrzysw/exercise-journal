import { expect, test } from "@playwright/test";

/**
 * M9-1 组间计时器：
 *  - 每组行的「✓ 休息」能起表；
 *  - 暂停后数字不再走；
 *  - 加时是围绕当前剩余算的；
 *  - 跳过回到 idle（不残留）；
 *  - 面板自己也能起表。
 *
 * 只测行为，不测声音：Playwright 听不到 Web Audio，而且响铃失败也不该让计时失败。
 */
test("组间计时：行按钮起表、暂停、加时、跳过", async ({ page }) => {
  await page.goto("/journal/new");

  const panel = page.locator("[data-rest-timer]");
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("data-rest-timer-phase", "idle");
  await expect(panel.locator("[data-rest-timer-remaining]")).toHaveText("1:30");

  const rowButton = page.locator("[data-rest-start]").first();
  await expect(rowButton).toBeVisible();
  await rowButton.click();

  await expect(panel).toHaveAttribute("data-rest-timer-phase", "running");
  const remaining = panel.locator("[data-rest-timer-remaining]");
  const firstValue = Number(await remaining.getAttribute("data-rest-timer-remaining"));
  expect(firstValue).toBeGreaterThan(80);
  expect(firstValue).toBeLessThanOrEqual(90);

  await page.getByRole("button", { name: "暂停" }).click();
  await expect(panel).toHaveAttribute("data-rest-timer-phase", "paused");

  const pausedValue = await remaining.getAttribute("data-rest-timer-remaining");
  await page.waitForTimeout(700);
  await expect(remaining).toHaveAttribute("data-rest-timer-remaining", pausedValue ?? "");

  await page.getByRole("button", { name: "+15 秒" }).click();
  const adjusted = Number(await remaining.getAttribute("data-rest-timer-remaining"));
  expect(adjusted).toBeGreaterThan(Number(pausedValue));

  await page.getByRole("button", { name: "跳过" }).click();
  await expect(panel).toHaveAttribute("data-rest-timer-phase", "idle");
  await expect(remaining).toHaveText("1:30");
});

test("组间计时：面板里的「开始」也能起表", async ({ page }) => {
  await page.goto("/journal/new");

  const panel = page.locator("[data-rest-timer]");
  await panel.locator("[data-rest-timer-start]").click();

  await expect(panel).toHaveAttribute("data-rest-timer-phase", "running");
  await page.getByRole("button", { name: "暂停" }).click();
  await expect(panel).toHaveAttribute("data-rest-timer-phase", "paused");
});
