import { expect, test } from "@playwright/test";

/**
 * M2-2：饮食日志可写的端到端。
 *
 * 三条覆盖「闭环」的三个断点：
 *   1. 记一条 → 出现在列表 → 当日合计跟着涨 → 刷新还在（真的写进了 localStorage）；
 *   2. 删一条 → 两击确认 → 从列表消失 → 撤销 → 原样回来；
 *   3. 合计是「按 Food 现算」的：150 g 鸡胸 = 159 kcal，不是把 100 g 的数字抄一份。
 *
 * 为什么要断言合计：这一页最容易出的错是「列表对了，合计没跟上」——
 * 单测测不到（合计在渲染期算），截图也看不出（数字看着都合理）。
 */

const today = () => new Date().toLocaleDateString("sv-SE");

test("记一条 150 g 鸡胸：出现在列表、合计 = 159 kcal、刷新后还在", async ({ page }) => {
  await page.goto("/journal/diet");
  await page.locator('form[data-hydrated="true"]').waitFor();

  await page.getByLabel("搜索食物").fill("鸡胸");
  await page.getByRole("button", { name: /鸡胸/ }).first().click();
  await page.getByLabel("克数").fill("150");
  await page.getByRole("button", { name: "记下这一条" }).click();

  // 条目出现：同一天的那一栏里有一条 150 g
  const day = page.locator(`[data-day-total="${today()}"]`);
  await expect(day).toHaveAttribute("data-total-kcal", "159");
  await expect(page.getByText("已记 150 g 鸡胸", { exact: false })).toBeVisible();

  await page.reload();
  await expect(page.locator(`[data-day-total="${today()}"]`)).toHaveAttribute(
    "data-total-kcal",
    "159",
  );
});

test("再记 50 g：同日合计变成 212 kcal（159 + 53）", async ({ page }) => {
  await page.goto("/journal/diet");
  await page.locator('form[data-hydrated="true"]').waitFor();

  for (const grams of ["150", "50"]) {
    await page.getByLabel("搜索食物").fill("鸡胸");
    await page.getByRole("button", { name: /鸡胸/ }).first().click();
    await page.getByLabel("克数").fill(grams);
    await page.getByRole("button", { name: "记下这一条" }).click();
    await expect(page.getByText(`已记 ${grams} g 鸡胸`, { exact: false })).toBeVisible();
  }

  await expect(page.locator(`[data-day-total="${today()}"]`)).toHaveAttribute(
    "data-total-kcal",
    "212",
  );
});

test("记「昨天」那顿饭：保存后日期不被重置回今天", async ({ page }) => {
  await page.goto("/journal/diet");
  // 先等水合：SSR 的日期框在 React 挂载前就能填，填了会被初始化覆盖成今天（真实竞态）
  await page.locator('form[data-hydrated="true"]').waitFor();

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const ymd = yesterday.toLocaleDateString("sv-SE");

  const dateInput = page.getByLabel("日期 Date");
  await dateInput.fill(ymd);
  await page.getByLabel("搜索食物").fill("鸡胸");
  await page.getByRole("button", { name: /鸡胸/ }).first().click();
  await page.getByLabel("克数").fill("100");
  await page.getByRole("button", { name: "记下这一条" }).click();
  await expect(page.getByText("已记 100 g 鸡胸", { exact: false })).toBeVisible();

  // 关键：日期还停在昨天 —— 记昨天晚餐的人不该每次都重选
  await expect(dateInput).toHaveValue(ymd);
  // 条目落在昨天那一栏，不是今天
  await expect(page.locator(`[data-day-total="${ymd}"]`)).toHaveAttribute(
    "data-total-kcal",
    "106",
  );
});

test("删掉一条要两击确认，撤销后原样回来", async ({ page }) => {
  await page.goto("/journal/diet");
  await page.locator('form[data-hydrated="true"]').waitFor();
  await page.getByLabel("搜索食物").fill("鸡胸");
  await page.getByRole("button", { name: /鸡胸/ }).first().click();
  await page.getByLabel("克数").fill("120");
  await page.getByRole("button", { name: "记下这一条" }).click();
  await expect(page.locator(`[data-day-total="${today()}"]`)).toHaveAttribute(
    "data-total-kcal",
    "127",
  );

  // 第一击只变成「确认删除」，条目还在
  const row = page.locator("[data-diet-row]", { hasText: "鸡胸" }).first();
  const delBtn = row.getByRole("button").last();
  await delBtn.click();
  await expect(delBtn).toHaveText("确认删除");
  await expect(row).toBeVisible();

  // 第二击才真删
  await delBtn.click();
  await expect(page.locator(`[data-day-total="${today()}"]`)).toBeHidden();

  const undo = page.getByRole("status").filter({ hasText: "内可撤销" });
  await expect(undo).toBeVisible();
  await undo.getByRole("button", { name: "撤销删除" }).click();
  await expect(page.locator(`[data-day-total="${today()}"]`)).toHaveAttribute(
    "data-total-kcal",
    "127",
  );
});
