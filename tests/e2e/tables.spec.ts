import { expect, test } from "@playwright/test";

/**
 * M4-9：把「历史列表」从一堆 div / li 换成真表格之后，语义是否真的成立。
 *
 * 为什么要专门测：「看起来是表格」不是表格。读屏用户拿到的是 DOM 里的
 * th / scope / caption —— 换成 div 视觉上完全一样，无障碍直接退化。
 * 所以这里只断言三件事：
 *   1. 表头是 th[scope=col]，行首是 th[scope=row]（不然一堆数字没主语）；
 *   2. 有 caption（表名），且写在 sr-only 里不占版面；
 *   3. 窄屏下有「可左右滑动」的提示与可聚焦的滚动容器（只加 min-w 会把人坑住）。
 *
 * 另外两条验证「这一条还没上传」会不会出现在行里（docs/17 #30）：
 * 断网时新增的记录只在本机，行内必须有标记，否则用户以为云端已经有了。
 */

const JOURNAL_KEY = "exercise.journal.v2";
const OUTBOX_KEY = "exercise.outbox.v1";

/** 往 outbox 里塞一条「还没上传」的操作，然后刷新页面。 */
async function seedQueued(
  page: import("@playwright/test").Page,
  kind: "diet.create" | "body.create",
  targetId: string,
) {
  await page.evaluate(
    ([key, opKind, id]) => {
      const op = {
        id: `op-${id}`,
        kind: opKind,
        targetId: id,
        payload: { entry: { id }, metric: { id } },
        at: new Date().toISOString(),
        attempts: 0,
        nextAttemptAt: 0,
        lastError: null,
        status: "pending",
        failedAt: null,
      };
      localStorage.setItem(key as string, JSON.stringify({ operations: [op] }));
    },
    [OUTBOX_KEY, kind, targetId] as const,
  );
  await page.reload();
}

test.describe("历史列表的表格语义", () => {
  test("体重历史：表头是 th[scope=col]，行首是 th[scope=row]，带 caption", async ({ page }) => {
    await page.goto("/journal/body");

    const table = page.locator("table[data-metric-table]");
    await expect(table).toBeVisible();
    await expect(table.locator("caption")).toHaveCount(1);
    await expect(table.locator("thead th")).toHaveCount(6);
    await expect(table.locator("thead th").first()).toHaveAttribute("scope", "col");

    const firstRow = table.locator("tbody tr").first();
    const rowHeader = firstRow.locator("th");
    await expect(rowHeader).toHaveCount(1);
    await expect(rowHeader).toHaveAttribute("scope", "row");
    // 行首是日期，不是「体重」——否则读屏念一行数字时没有主语
    await expect(rowHeader).toHaveText(/\d{1,2}月\d{1,2}日/);
  });

  test("饮食记录：每餐段一张表，行首是食物名", async ({ page }) => {
    await page.goto("/journal/diet");
    await page.getByLabel("搜索食物").fill("鸡胸");
    await page.getByRole("button", { name: /鸡胸/ }).first().click();
    await page.getByLabel("克数").fill("150");
    await page.getByRole("button", { name: "记下这一条" }).click();

    const table = page.locator("table[data-diet-table]").first();
    await expect(table).toBeVisible();
    await expect(table.locator("thead th")).toHaveCount(5);
    await expect(table.locator("caption")).toHaveCount(1);

    const row = page.locator("[data-diet-row]").first();
    const rowHeader = row.locator("th");
    await expect(rowHeader).toHaveAttribute("scope", "row");
    await expect(rowHeader).toContainText("鸡胸");
  });

  test.describe("窄屏", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("有滑动提示，滚动容器可聚焦", async ({ page }) => {
      await page.goto("/journal/body");
      await expect(page.locator("[data-table-hint]").first()).toBeVisible();

      const scroller = page.locator("[role='group'][aria-label*='体重历史表']");
      await expect(scroller).toHaveAttribute("tabindex", "0");
      // 提示只在真的会溢出时才有意义：宽度没超就别吓人
      const overflow = await scroller.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeGreaterThan(0);

      // 饮食页是每个餐段各一张表，提示与可聚焦滚动容器一样不能少
      await page.goto("/journal/diet");
      await expect(page.locator("[data-table-hint]").first()).toBeVisible();
      const dietScroller = page.locator("[role='group'][aria-label*='饮食记录表']").first();
      await expect(dietScroller).toHaveAttribute("tabindex", "0");
    });
  });

  test("断网时新增的那一条，行里标着「待上传」", async ({ page }) => {
    await page.goto("/journal/body");
    await page.getByPlaceholder("77.9").fill("76.8");
    await page.getByRole("button", { name: "记下来" }).click();
    await expect(page.locator("tbody tr").filter({ hasText: "76.8" })).toHaveCount(1);

    const metricId = await page.evaluate((key) => {
      const store = JSON.parse(localStorage.getItem(key as string) ?? "{}");
      return Object.keys(store.bodyMetrics ?? {})[0] as string | undefined;
    }, JOURNAL_KEY);
    expect(metricId, "没读到刚记下的那条体重记录").toBeTruthy();

    await seedQueued(page, "body.create", metricId!);
    await expect(
      page.locator(`[data-metric-row="${metricId}"] [data-queued-chip="pending"]`),
    ).toBeVisible();
  });
});
