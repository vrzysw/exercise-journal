import { expect, test } from "@playwright/test";

/**
 * M2-1：编辑已有记录 + 删除后的 10 秒撤销。
 *
 * 只测"用户看得见的结果"：URL、页面上写的字、列表里还在不在。
 * 倒计时的秒数不测具体值（它是 200ms 一跳的动画，断言精确秒数只会变得脆弱），
 * 但"撤销条确实出现了"和"点了撤销记录真的回来"必须钉死。
 */
const name = (suffix: string) => `M2-1 ${suffix} ${Math.random().toString(36).slice(2, 7)}`;

test("改一条记录：详情与列表都跟着变", async ({ page }) => {
  const original = name("原主题");
  const edited = name("改后");

  await page.goto("/journal/new");
  await page.getByPlaceholder("下肢 · 蹲").fill(original);
  await page.getByRole("button", { name: /保存这次训练/ }).click();
  await expect(page).toHaveURL(/\/journal\/workout\/w-/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(original);

  await page.getByRole("link", { name: "编辑这条记录" }).click();
  await expect(page).toHaveURL(/\/edit$/);

  const session = page.getByPlaceholder("下肢 · 蹲");
  await expect(session).toHaveValue(original);
  await session.fill(edited);

  // 顺手改第 1 组的重量，验证"整组列表一起提交"真的生效
  const weight = page.locator('input[type="number"][step="0.5"]').first();
  await weight.fill("77.5");

  await page.getByRole("button", { name: /保存修改/ }).click();
  await expect(page).toHaveURL(/\/journal\/workout\/w-/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(edited);
  await expect(page.getByText("77.5 kg").first()).toBeVisible();

  await page.getByRole("link", { name: "← 返回列表" }).click();
  await expect(page.getByRole("link", { name: edited, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: original, exact: true })).toHaveCount(0);
});

test("删除后 10 秒内撤销：记录原样回来", async ({ page }) => {
  const title = name("待删");

  await page.goto("/journal/new");
  await page.getByPlaceholder("下肢 · 蹲").fill(title);
  await page.getByRole("button", { name: /保存这次训练/ }).click();
  await expect(page).toHaveURL(/\/journal\/workout\/w-/);
  const url = page.url();

  await page.getByRole("button", { name: "删除这条记录" }).click();
  await page.getByRole("button", { name: "确认删除" }).click();

  const banner = page.getByRole("status").filter({ hasText: "秒内可撤销" });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText(title);

  await page.getByRole("button", { name: "撤销删除" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  expect(page.url()).toBe(url); // 同一条记录，链接不失效

  await page.getByRole("link", { name: "← 返回列表" }).click();
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
});

test("放弃撤销：回到列表，记录真的没了", async ({ page }) => {
  const title = name("放弃");

  await page.goto("/journal/new");
  await page.getByPlaceholder("下肢 · 蹲").fill(title);
  await page.getByRole("button", { name: /保存这次训练/ }).click();
  await expect(page).toHaveURL(/\/journal\/workout\/w-/);

  await page.getByRole("button", { name: "删除这条记录" }).click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await page.getByRole("button", { name: "不用了" }).click();

  await expect(page).toHaveURL(/\/journal\/workout$/);
  await expect(page.getByRole("link", { name: title, exact: true })).toHaveCount(0);
});
