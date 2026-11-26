import { expect, test } from "@playwright/test";

/**
 * M2-4：训练计划 → 开练。
 *
 * 走的是这条路：写一份计划（两个动作 4+3 组）→ 列表里能看到目标 →
 * 点「从这份开始练」→ 表单按行序摊成 7 行 → 重量留空（保存必须被拦）→
 * 逐行填重量 → 保存成功 → 回到列表，计划本身一个字都没被改写。
 */
test("写一份计划，从它开练，计划本身不被改写", async ({ page }) => {
  await page.goto("/journal/routines/new");

  await page.getByPlaceholder("周一 · 上肢推").fill("E2E 周一 · 上肢推");
  await page.getByPlaceholder("8 周，每周两次").fill("两天一周");

  // 第 1 行：默认给的空行，改成卧推 4 组 × 8 次
  await page.getByLabel("动作 Exercise").first().selectOption("x-bench-press");
  await page.getByLabel("目标组数 Sets").first().fill("4");
  await page.getByLabel("每组次数 Reps").first().fill("8");

  // 第 2 行：加杠铃划船 3 组 × 10 次
  await page.getByRole("button", { name: "+ 加一个动作" }).click();
  await page.getByLabel("动作 Exercise").nth(1).selectOption("x-barbell-row");
  await page.getByLabel("目标组数 Sets").nth(1).fill("3");
  await page.getByLabel("每组次数 Reps").nth(1).fill("10");

  await expect(page.getByText(/2 个动作 · 共 7 组/)).toBeVisible();
  await page.getByRole("button", { name: "存下这份计划" }).click();

  await expect(page).toHaveURL(/\/journal\/routines$/);
  const card = page.locator("[data-routine-id]").first();
  await expect(card).toContainText("E2E 周一 · 上肢推");
  await expect(card).toContainText("2 个动作");
  await expect(card).toContainText("7 组");

  // 从计划开练：主题预填、组次摊成 7 行、重量全空
  await card.getByRole("link", { name: "从这份开始练" }).click();
  await expect(page).toHaveURL(/\/journal\/new\?routine=/);
  await expect(page.getByPlaceholder("下肢 · 蹲")).toHaveValue("E2E 周一 · 上肢推");
  await expect(page.getByText(/从计划「E2E 周一 · 上肢推」开练/)).toBeVisible();

  const weights = page.getByLabel("重量 kg");
  const reps = page.getByLabel("次数", { exact: true });
  await expect(weights).toHaveCount(7);
  await expect(reps.nth(0)).toHaveValue("8");
  await expect(reps.nth(3)).toHaveValue("8");
  await expect(reps.nth(4)).toHaveValue("10");

  // 重量留空就保存：必须被拦，且提示说清第几组
  await page.getByRole("button", { name: "保存这次训练" }).click();
  await expect(page.getByText(/第 1 组还没填重量/)).toBeVisible();
  await expect(page).toHaveURL(/\/journal\/new\?routine=/);

  // 逐行填重量（前 4 组杠铃 60，后 3 组 40）
  for (let i = 0; i < 7; i += 1) {
    await weights.nth(i).fill(i < 4 ? "60" : "40");
  }
  await page.getByRole("button", { name: "保存这次训练" }).click();

  await expect(page).toHaveURL(/\/journal\/workout\/w-/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E 周一 · 上肢推");
  // 4 组 × 8 次 × 60 + 3 组 × 10 次 × 40 = 1920 + 1200 = 3120 kg → 详情页折成「3.1 吨」
  await expect(page.getByText("3.1 吨")).toBeVisible();

  // 计划没被反写：还是 2 个动作 7 组
  await page.goto("/journal/routines");
  await expect(page.locator("[data-routine-id]").first()).toContainText("2 个动作");
  await expect(page.locator("[data-routine-id]").first()).toContainText("7 组");
});

test("计划可以改、可以删，删了能撤销", async ({ page }) => {
  await page.goto("/journal/routines/new");
  await page.getByPlaceholder("周一 · 上肢推").fill("E2E 要删的计划");
  await page.getByLabel("动作 Exercise").first().selectOption("x-plank");
  await page.getByLabel("目标组数 Sets").first().fill("3");
  await page.getByLabel("每组次数 Reps").first().fill("1");
  await page.getByRole("button", { name: "存下这份计划" }).click();

  const card = page.locator("[data-routine-id]").first();
  await expect(card).toContainText("E2E 要删的计划");

  // 改：改名字
  await card.getByRole("link", { name: "改" }).click();
  await expect(page).toHaveURL(/\/journal\/routines\/r-.+\/edit$/);
  await page.getByPlaceholder("周一 · 上肢推").fill("E2E 改过的计划");
  await page.getByRole("button", { name: "保存修改" }).click();

  await expect(page).toHaveURL(/\/journal\/routines$/);
  await expect(page.locator("[data-routine-id]").first()).toContainText("E2E 改过的计划");

  // 删：两击确认，然后撤销
  const row = page.locator("[data-routine-id]").first();
  await row.getByRole("button", { name: /删/ }).click();
  await row.getByRole("button", { name: "确认删除" }).click();
  await expect(page.getByRole("status")).toContainText("10 秒内可撤销");
  await expect(page.locator("[data-routine-id]")).toHaveCount(0);

  await page.getByRole("button", { name: "撤销删除" }).click();
  await expect(page.locator("[data-routine-id]").first()).toContainText("E2E 改过的计划");
});
