import { expect, test } from "@playwright/test";

/**
 * M4-10 / docs/17 #22：从计划开练时，就地改目标组次。
 *
 * 以前只能退出去改计划、再重新点「从这份开始练」。现在这一屏就能改，
 * 但**改的是这次开练的组次行**——计划要不要跟着改，由「把改动存回计划」显式决定。
 * 第二条用例守的就是这个边界：不按那个按钮，计划一个字都不许动。
 */

async function createRoutine(page: import("@playwright/test").Page, name: string) {
  await page.goto("/journal/routines/new");
  await page.getByPlaceholder("周一 · 上肢推").fill(name);
  await page.getByLabel("动作 Exercise").first().selectOption("x-bench-press");
  await page.getByLabel("目标组数 Sets").first().fill("3");
  await page.getByLabel("每组次数 Reps").first().fill("8");
  await page.getByRole("button", { name: "存下这份计划" }).click();
  await expect(page).toHaveURL(/\/journal\/routines$/);
}

test("开练页加组改次数，组次行跟着变；按「存回计划」才动计划本身", async ({ page }) => {
  await createRoutine(page, "E2E 目标可改");
  await page
    .locator("[data-routine-id]")
    .first()
    .getByRole("link", { name: "从这份开始练" })
    .click();
  await expect(page).toHaveURL(/\/journal\/new\?routine=/);

  const editor = page.locator("[data-plan-editor]");
  await expect(editor).toBeVisible();

  const row = page.locator('[data-plan-row="x-bench-press"]');
  await expect(row.locator("[data-plan-sets]")).toHaveText("3");
  await expect(row.locator("[data-plan-reps]")).toHaveValue("8");

  const reps = page.getByLabel("次数", { exact: true });
  await expect(reps).toHaveCount(3);

  // 加两组：组次行从 3 变 5
  await row.locator("[data-plan-inc]").click();
  await row.locator("[data-plan-inc]").click();
  await expect(row.locator("[data-plan-sets]")).toHaveText("5");
  await expect(row.locator("[data-plan-rows]")).toHaveText("下面 5 行");
  await expect(reps).toHaveCount(5);

  // 改目标次数：5 行全都变 10
  await row.locator("[data-plan-reps]").fill("10");
  for (let i = 0; i < 5; i += 1) {
    await expect(reps.nth(i)).toHaveValue("10");
  }

  // 存回计划 → 计划卡片变成 5 组
  await page.locator("[data-plan-save]").click();
  await expect(page.locator("[data-plan-saved]")).toHaveText("已存回计划");

  await page.goto("/journal/routines");
  const card = page.locator("[data-routine-id]").first();
  await expect(card).toContainText("5 组");
  await expect(card).toContainText("5 组 × 10 次");
});

test("不按「存回计划」，计划就还是原来那份", async ({ page }) => {
  await createRoutine(page, "E2E 计划不被反写");
  await page
    .locator("[data-routine-id]")
    .first()
    .getByRole("link", { name: "从这份开始练" })
    .click();

  const row = page.locator('[data-plan-row="x-bench-press"]');
  const reps = page.getByLabel("次数", { exact: true });
  await expect(reps).toHaveCount(3);

  // 减一组、改次数，然后**不**存回计划
  await row.locator("[data-plan-dec]").click();
  await expect(reps).toHaveCount(2);
  await expect(page.locator("[data-plan-saved]")).toHaveCount(0);

  await page.goto("/journal/routines");
  const card = page.locator("[data-routine-id]").first();
  await expect(card).toContainText("3 组");
  await expect(card).toContainText("3 组 × 8 次");
});
