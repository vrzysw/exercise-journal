import { expect, test } from "@playwright/test";

/**
 * M6-7：分页在界面上要像「有意的设计」，而不是「怎么少了一半」。
 *
 * 三条断言：
 *   1. 首屏只渲染一页（50 条），不是把 60 条一次性铺出来；
 *   2. 点「加载更多」后变 60 条，按钮消失、出现「没有更多了」；
 *   3. 读屏用户能听到「又加载了 N 条」（aria-live），不必自己数行。
 */

const JOURNAL_KEY = "exercise.journal.v2";

function seedStore(count: number): string {
  const workouts: Record<string, unknown> = {};
  for (let index = 0; index < count; index += 1) {
    const id = `w-long-${index}`;
    const day = String((index % 28) + 1).padStart(2, "0");
    workouts[id] = {
      id,
      date: `2026-01-${day}`,
      sessionName: `长列表 ${index + 1}`,
      durationMin: 30,
      note: null,
      sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
      createdAt: "2026-01-01T09:00:00.000Z",
      updatedAt: "2026-01-01T09:00:00.000Z",
      revision: 1,
    };
  }
  return JSON.stringify({
    version: 2,
    workouts,
    bodyMetrics: {},
    dietEntries: {},
    routines: {},
  });
}

test.describe("长列表分页（M6-7）", () => {
  test("首屏 50 条 → 加载更多 → 到底提示", async ({ page }) => {
    const store = seedStore(60);
    await page.addInitScript(
      ([key, payload]) => {
        localStorage.setItem(key as string, payload as string);
        // 别让首次访问再播 9 条示例数据，把 60 条挤成 69 条
        localStorage.setItem("exercise.journal.seeded", "1");
      },
      [JOURNAL_KEY, store] as const,
    );

    await page.goto("/journal/workout");

    // 1) 首屏只有一页
    await expect(page.locator("[data-workout-row]")).toHaveCount(50);
    await expect(page.locator("[data-load-more]")).toBeVisible();

    // 2) 点一次：60 条，按钮消失，出现到底提示
    await page.locator("[data-load-more]").click();
    await expect(page.locator("[data-workout-row]")).toHaveCount(60);
    await expect(page.locator("[data-load-more]")).toHaveCount(0);
    await expect(page.locator("[data-list-end]")).toContainText("没有更多了");

    // 3) 读屏播报
    await expect(page.locator("[data-load-more-status]")).toContainText("又加载了 10 条");
  });

  /**
   * M8-3：1000 条也不许把首屏拖死。
   *
   * 断言的是「分页在长数据下仍按页渲染」——DOM 里只有 50 行，
   * 翻两页到 150 行，且两次点击都在 10 秒内完成（远宽于实测，
   * 防的是分页哪天退化成一次性渲染 1000 行）。
   */
  test("1000 条：首屏仍只渲染 50，翻两页到 150", async ({ page }) => {
    const store = seedStore(1000);
    await page.addInitScript(
      ([key, payload]) => {
        localStorage.setItem(key as string, payload as string);
        localStorage.setItem("exercise.journal.seeded", "1");
      },
      [JOURNAL_KEY, store] as const,
    );

    await page.goto("/journal/workout");
    await expect(page.locator("[data-workout-row]")).toHaveCount(50);

    const started = Date.now();
    await page.locator("[data-load-more]").click();
    await expect(page.locator("[data-workout-row]")).toHaveCount(100);
    await page.locator("[data-load-more]").click();
    await expect(page.locator("[data-workout-row]")).toHaveCount(150);

    expect(Date.now() - started).toBeLessThan(10_000);
  });
});
