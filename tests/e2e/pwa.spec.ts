import { expect, test } from "@playwright/test";

/**
 * M4-1 的 PWA 验收。
 *
 * 这些断言都打在生产构建上（webServer 就是 `npm run build && npm start`），
 * 因为 Service Worker 只在生产里注册——dev 里注册会把 `_next/static` 缓存住，
 * 热更新失效（见 `ServiceWorkerRegistrar.tsx` 注释）。
 */

test("清单：名字、独立窗口、图标三种尺寸都在", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("manifest");

  const manifest = await response.json();
  expect(manifest.name).toContain("EXERCISE");
  expect(manifest.short_name).toBe("EXERCISE");
  expect(manifest.start_url).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.background_color.toLowerCase()).toBe("#0b0b0c");
  expect(manifest.theme_color.toLowerCase()).toBe("#0b0b0c");

  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toContain("192x192");
  expect(sizes).toContain("512x512");
  expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(true);

  // 清单里写的每个图标都必须真能取到，否则装到桌面就是一个破格子
  for (const icon of manifest.icons as { src: string }[]) {
    const head = await request.get(icon.src);
    expect(head.status(), `${icon.src} 应该能取到`).toBe(200);
    expect(head.headers()["content-type"]).toContain("image/png");
  }
});

test("Service Worker 与兜底页都能取到", async ({ request }) => {
  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(sw.headers()["content-type"]).toContain("javascript");
  const body = await sw.text();
  expect(body).toMatch(/exercise-shell-v\d+/);
  expect(body).toContain("/offline");
  // 写操作绝不能被 SW 缓存
  expect(body).toContain('request.method !== "GET"');

  const offline = await request.get("/offline");
  expect(offline.status()).toBe(200);
  expect(await offline.text()).toContain("现在连不上网");
});

test("断网之后，刷新首页仍然能看到壳，而不是浏览器的错误页", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("先读懂身体");

  // 等 SW 真正接管这个页面（ready 只说明激活，claim 之后当前页才算被控制）
  const controlled = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    for (let i = 0; i < 40 && !navigator.serviceWorker.controller; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return { scope: registration.scope, controlled: Boolean(navigator.serviceWorker.controller) };
  });
  expect(controlled.scope).toContain("/");
  expect(controlled.controlled).toBe(true);

  // 先联网刷一次，确保导航响应进了缓存
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("先读懂身体");

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("先读懂身体");
    // 空态/状态行在客户端算，断网时也要能出来（说明 JS 与数据都在本地）
    await expect(page.locator("[data-journal-status]")).toHaveAttribute("data-journal-status", "ready");
  } finally {
    await context.setOffline(false);
  }
});

test("断网打开一个没缓存过的页：给兜底页，别拿首页冒充", async ({ page, context }) => {
  // 只访问首页并等 SW 接管，**故意不访问 /privacy**，让它保持"没缓存"
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 40 && !navigator.serviceWorker.controller; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });
  await page.reload();

  await context.setOffline(true);
  try {
    await page.goto("/privacy");
    // 关键是「地址栏与内容一致」：SW 会 302 到 /offline，所以这里要看到兜底页本身
    await expect(page).toHaveURL(/\/offline$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("现在连不上网");
  } finally {
    await context.setOffline(false);
  }
});
