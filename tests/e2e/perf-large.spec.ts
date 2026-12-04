import { expect, test } from "@playwright/test";

/**
 * M8-3：浏览器侧长列表（1000 条训练）。
 *
 * 压测脚本（docs/30）量的是「服务器 + 网络」，这一条量的是「数据落到浏览器之后」：
 * 1000 条记录仍只渲染一页 50 行，首行可见时间与加载更多的响应都要有读数。
 *
 * 门槛策略沿用 tests/e2e/perf.spec.ts：**本机量、CI 只报告**。
 * 机器快慢差异太大，把 1.5 s 钉进 CI 只会得到假红；它的作用是抓「哪天变成
 * 一次性渲染 1000 行」这种塌方。
 */

const JOURNAL_KEY = "exercise.journal.v2";

function seedThousand(): string {
  const workouts: Record<string, unknown> = {};
  for (let index = 0; index < 1000; index += 1) {
    const id = `w-perf-${index}`;
    const day = String((index % 28) + 1).padStart(2, "0");
    workouts[id] = {
      id,
      date: `2026-01-${day}`,
      sessionName: `压测 ${index + 1}`,
      durationMin: 30,
      note: null,
      sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
      createdAt: "2026-01-01T09:00:00.000Z",
      updatedAt: "2026-01-01T09:00:00.000Z",
      revision: 1,
    };
  }
  return JSON.stringify({ version: 2, workouts, bodyMetrics: {}, dietEntries: {}, routines: {} });
}

test.describe("长列表浏览器侧（M8-3）", () => {
  test.skip(process.env.SKIP_PERF === "1", "本地临时跳过：SKIP_PERF=1");

  test("1000 条：首行可见 + 加载更多都有读数", async ({ page }) => {
    const store = seedThousand();
    await page.addInitScript(
      ([key, payload]) => {
        localStorage.setItem(key as string, payload as string);
        localStorage.setItem("exercise.journal.seeded", "1");
        // longtask 总时长：滚动/翻页期间主线程被占多久
        const bucket = { longtask: 0 };
        (window as unknown as { __perfLarge: typeof bucket }).__perfLarge = bucket;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) bucket.longtask += entry.duration;
        }).observe({ type: "longtask", buffered: true });
      },
      [JOURNAL_KEY, store] as const,
    );

    await page.goto("/journal/workout", { waitUntil: "load" });
    await expect(page.locator("[data-workout-row]")).toHaveCount(50);

    // 首行可见 ≈ 导航开始到这一行出现的耗时（含 50 行渲染与 hydration）
    const firstRowMs = await page.evaluate(() => performance.now());

    const started = Date.now();
    await page.locator("[data-load-more]").click();
    await expect(page.locator("[data-workout-row]")).toHaveCount(100);
    const loadMoreMs = Date.now() - started;

    const longtaskMs = await page.evaluate(
      () => (window as unknown as { __perfLarge?: { longtask: number } }).__perfLarge?.longtask ?? 0,
    );

    console.log(
      `[perf-large] 1000 条 · 首行 ${Math.round(firstRowMs)}ms · 加载更多 ${loadMoreMs}ms · longtask ${Math.round(longtaskMs)}ms`,
    );

    // 量到数才算测到
    expect(firstRowMs).toBeGreaterThan(0);
    // CI 只报告（机器敏感）；本机按 SLO 1.5 s 抓塌方
    if (process.env.CI !== "true") {
      expect(firstRowMs, "1000 条首行超过 1.5 s").toBeLessThan(1500);
      expect(loadMoreMs, "加载更多超过 1.5 s").toBeLessThan(1500);
    }
  });
});
