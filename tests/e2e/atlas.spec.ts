import { expect, test } from "@playwright/test";

/**
 * M1-5 自绘 SVG 的运行时验收（单测只能测几何数据，画得对不对得看真页面）。
 *
 * 这里断言的是"语义 + 零外部请求"：
 *  - 三个图各自带 data-atlas 标记，能按图定位；
 *  - 肌肉列表页的小图是 aria-hidden；详情页不再画 2D 图，改由 3D 嵌入台承担；
 *  - 没有任何一张图是从外部加载的（全站不该出现 <img> 或内容图片请求）。
 */

test.describe("人体示意图 / 器械图标 / 食物图标", () => {
  test("肌肉详情页：2D 示意图已移除，改为 3D 嵌入台", async ({ page }) => {
    await page.goto("/muscles/pectoralis-major");
    await expect(page.locator("[data-muscle-3d-embed]")).toBeVisible();
    await expect(page.locator('svg[data-atlas="muscle-map"]')).toHaveCount(0);
  });

  test("肌肉列表页：卡片缩略图是带 alt 的静态 3D 截图", async ({ page }) => {
    await page.goto("/muscles");
    const thumb = page.locator('img[src^="/muscles/thumbs/"]').first();
    await expect(thumb).toBeAttached();
    await expect(thumb).toHaveAttribute("alt", /在人体上的位置/);
    await expect(thumb).toHaveAttribute("loading", "lazy");
  });

  test("器械详情页与列表页：按形态画，图注说明是示意图", async ({ page }) => {
    await page.goto("/equipment/leg-extension-machine");
    const glyph = page.locator('svg[data-atlas="equipment-glyph"]').first();
    await expect(glyph).toBeVisible();
    await expect(page.getByText(/器械示意/)).toBeVisible();

    await page.goto("/equipment");
    await expect(page.locator('svg[data-atlas="equipment-glyph"]').first()).toBeAttached();
  });

  test("营养页：食物卡片有分类插画，餐食条目有分类图标", async ({ page }) => {
    await page.goto("/nutrition");
    await expect(page.locator("[data-food-illustration]").first()).toBeAttached();

    await page.goto("/nutrition/meals/cut-breakfast");
    const mealGlyphs = page.locator('svg[data-atlas="food-glyph"]');
    await expect(mealGlyphs.first()).toBeAttached();
    expect(await mealGlyphs.count()).toBeGreaterThanOrEqual(2);
  });

  test("图片一律本地：没有外链图片，列表缩略图只来自 /muscles/thumbs/", async ({ page }) => {
    // 浏览器会自己抓站点图标（src/app/icon.svg / favicon.ico），那是标签页图标，
    // 不归"页面图片"管；这里只盯正文里的图片。
    const isBrowserChrome = (url: string) => /\/icon\.svg(\?|$)|\/favicon\.ico(\?|$)/i.test(url);
    const externalImages: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (isBrowserChrome(url)) return;
      const looksImage = req.resourceType() === "image" || /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(url);
      if (looksImage && !url.startsWith("http://127.0.0.1")) externalImages.push(url);
    });

    for (const path of ["/", "/muscles", "/muscles/pectoralis-major", "/equipment", "/nutrition"]) {
      await page.goto(path);
      const sources = await page
        .locator("img")
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("src") ?? ""));
      for (const src of sources) {
        expect(src).toMatch(/^\/muscles\/thumbs\/[a-z0-9-]+\.jpg$/);
      }
    }

    expect(externalImages, `出现了外链图片：${externalImages.join(", ")}`).toEqual([]);
  });
});
