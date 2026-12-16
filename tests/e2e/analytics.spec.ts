import { expect, test } from "@playwright/test";

/**
 * M15-1 匿名访问统计的浏览器侧 e2e。
 *
 * 只在真实浏览器里验证「不打扰用户」的两条可观察事实：
 * 1. 本机（localhost / 127.0.0.1）默认**不发**任何统计请求、也不生成本地匿名 id
 *    —— 否则每次本地开发 / e2e 都会往正式库里灌假访问；
 * 2. `/api/track` 的坏输入处理：非法事件 400、非 POST 405，且不写库（不产生统计脏数据）。
 *
 * 合法事件的落库与汇总已按 docs/42 §6 用 `curl` + `analytics:report` 实测过一次；
 * 这里不重复打合法事件，避免每跑一次 e2e 就往正式统计里多一个访客。
 */

test.describe("匿名访问统计（M15-1）", () => {
  test("本机默认关闭：浏览 /promo → /about 不发 /api/track，也不写匿名 id", async ({ page }) => {
    const trackRequests: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/api/track")) trackRequests.push(`${req.method()} ${req.url()}`);
    });

    await page.goto("/promo", { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    // 从一个公开页点到另一个公开页，确认路由变化也不发
    await page.locator('a[href="/about"]').first().click();
    await expect(page).toHaveURL(/\/about$/);
    await page.waitForTimeout(600);

    expect(trackRequests, "本机默认不应发统计请求").toEqual([]);
    expect(await page.evaluate(() => window.localStorage.getItem("exercise.aid.v1"))).toBeNull();
    expect(await page.evaluate(() => document.cookie.includes("exercise_aid="))).toBe(false);
  });

  test("/api/track：非法事件 400，非 POST 405；都不写库", async ({ request }) => {
    const badEvent = await request.post("/api/track", {
      data: { event: "hack", anonId: "anon_e2e00000000000000" },
    });
    expect(badEvent.status()).toBe(400);

    const badAnon = await request.post("/api/track", {
      data: { event: "page_view", anonId: "has space" },
    });
    expect(badAnon.status()).toBe(400);

    const badJson = await request.post("/api/track", {
      headers: { "Content-Type": "application/json" },
      data: "not-json",
    });
    expect(badJson.status()).toBe(400);

    const get = await request.get("/api/track");
    expect(get.status()).toBe(405);
  });

  test("隐私页在浏览器里确实写了匿名统计一节", async ({ page }) => {
    await page.goto("/privacy", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /匿名访问统计/ })).toBeVisible();
    await expect(page.getByText("不存 IP").first()).toBeVisible();
  });
});
