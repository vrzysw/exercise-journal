import { expect, test } from "@playwright/test";

/**
 * 运行时性能（docs/17 #5 的第二半）。
 *
 * 为什么不直接用 Lighthouse：它的分数是「加载 + 一堆可访问性/SEO 审计」的加权，
 * 版本一升级数字就漂；而且它要额外拉一个 Chrome，CI 里慢且脆。
 * 这里只量三个真有用的量，用浏览器自己的 PerformanceObserver 量：
 *   LCP（最大内容绘制）· CLS（累计布局偏移）· TBT 近似（长任务超出 50ms 的部分累加）
 *
 * 门槛故意放得宽（LCP 4s / CLS 0.1 / TBT 800ms）：CI 机器慢、雨伞下跑，
 * 钉太死只会得到假红。它们的作用是**抓塌方**（比如哪天首屏多挂了 300 kB 组件），
 * 不是抓 3% 的波动——3% 那种交给 `npm run check:budget` 的体积预算。
 *
 * 每条用例都断言 `lcp > 0`：量不到数（观察器没装上、页面没渲染）
 * 和「性能很好」是两件事，不能混成同一个绿。
 */

interface PerfSample {
  lcp: number;
  cls: number;
  tbt: number;
}

const PAGES = [
  { path: "/", name: "首页" },
  { path: "/journal/workout", name: "训练记录" },
  { path: "/nutrition", name: "健身用餐" },
] as const;

async function measure(page: import("@playwright/test").Page, path: string): Promise<PerfSample> {
  await page.addInitScript(() => {
    const bucket = { lcp: 0, cls: 0, tbt: 0 };
    (window as unknown as { __perf: typeof bucket }).__perf = bucket;

    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        bucket.lcp = Math.max(bucket.lcp, entry.startTime);
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });

    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
        if (!shift.hadRecentInput) bucket.cls += shift.value ?? 0;
      }
    }).observe({ type: "layout-shift", buffered: true });

    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const over = entry.duration - 50;
        if (over > 0) bucket.tbt += over;
      }
    }).observe({ type: "longtask", buffered: true });
  });

  await page.goto(path, { waitUntil: "load" });
  // 等一拍，让 hydration 后的长任务与布局偏移都落进桶里
  await page.waitForTimeout(800);

  return page.evaluate(() => {
    const perf = (window as unknown as { __perf?: PerfSample }).__perf;
    return { lcp: perf?.lcp ?? 0, cls: perf?.cls ?? 0, tbt: perf?.tbt ?? 0 };
  });
}

test.describe("运行时性能", () => {
  // 本机被别的东西占满 CPU 时会假红：本地想跳过就 SKIP_PERF=1（CI 永远跑）
  test.skip(process.env.SKIP_PERF === "1", "本地临时跳过：SKIP_PERF=1");

  for (const target of PAGES) {
    test(`${target.name}：LCP / CLS / TBT 落在预算内`, async ({ page }) => {
      const sample = await measure(page, target.path);
      // 先把读数打出来：红了要知道是「多少」红的，而不是只知道「红了」
      console.log(
        `[perf] ${target.name} LCP ${Math.round(sample.lcp)}ms · CLS ${sample.cls.toFixed(3)} · TBT ${Math.round(sample.tbt)}ms`,
      );

      // 量到数才算测到（0 说明观察器没兜住，不是「很快」）
      expect(sample.lcp, `${target.name} 的 LCP 没测到`).toBeGreaterThan(0);
      expect(sample.lcp, `${target.name} LCP`).toBeLessThan(4000);
      expect(sample.cls, `${target.name} CLS`).toBeLessThan(0.1);
      expect(sample.tbt, `${target.name} TBT`).toBeLessThan(800);
    });
  }
});
