import { expect, test } from "@playwright/test";

/**
 * M1-5 自绘 SVG 的运行时验收（单测只能测几何数据，画得对不对得看真页面）。
 *
 * 这里断言的是"语义 + 零外部请求"：
 *  - 三个图各自带 data-atlas 标记，能按图定位；
 *  - 详情页的大图是 role="img" + <title>（读屏能念出来），卡片里的小图是 aria-hidden；
 *  - 没有任何一张图是从外部加载的（全站不该出现 <img> 或图片请求）。
 */

test.describe("人体示意图 / 器械图标 / 食物图标", () => {
  test("肌肉详情页：大图带 role=img 与标题，且高亮的是这块肌肉所属肌群", async ({ page }) => {
    await page.goto("/muscles/pectoralis-major");

    const map = page.locator('svg[data-atlas="muscle-map"]').first();
    await expect(map).toBeVisible();
    await expect(map).toHaveAttribute("role", "img");
    await expect(map).toHaveAttribute("data-highlight", "chest");

    // <title> 是 SVG 的无障碍名字，必须提到「胸部」
    await expect(map.locator("title")).toContainText("胸部");
    // 胸大肌那一格要亮着，大腿那格不该亮
    await expect(map.locator('[data-part="chest"]')).toHaveAttribute("data-active", "true");
    await expect(map.locator('[data-part="thigh-l"]')).toHaveAttribute("data-active", "false");
  });

  test("肌肉列表页：卡片里的小图是纯装饰，不进无障碍树", async ({ page }) => {
    await page.goto("/muscles");
    const cardGlyph = page.locator('svg[data-atlas="muscle-map"][aria-hidden="true"]').first();
    await expect(cardGlyph).toBeAttached();
    // 装饰图不该有 role=img，免得读屏把每张卡片都念一遍
    await expect(cardGlyph).not.toHaveAttribute("role", "img");
  });

  test("器械详情页与列表页：按形态画，带形态标签", async ({ page }) => {
    await page.goto("/equipment/leg-extension-machine");
    const glyph = page.locator('svg[data-atlas="equipment-glyph"]').first();
    await expect(glyph).toBeVisible();
    await expect(glyph).toHaveAttribute("role", "img");
    await expect(glyph.locator("title")).not.toBeEmpty();

    await page.goto("/equipment");
    await expect(page.locator('svg[data-atlas="equipment-glyph"]').first()).toBeAttached();
  });

  test("营养页：食物卡片与餐食条目都有分类图标", async ({ page }) => {
    await page.goto("/nutrition");
    await expect(page.locator('svg[data-atlas="food-glyph"]').first()).toBeAttached();

    await page.goto("/nutrition/meals/cut-breakfast");
    const mealGlyphs = page.locator('svg[data-atlas="food-glyph"]');
    await expect(mealGlyphs.first()).toBeAttached();
    expect(await mealGlyphs.count()).toBeGreaterThanOrEqual(2);
  });

  test("零外部图片：页面里没有 <img>，也没有内容图片请求", async ({ page }) => {
    // 浏览器会自己抓站点图标（src/app/icon.svg / favicon.ico），那是标签页图标，
    // 不归"页面图片"管；这里只盯正文里的图片。
    const isBrowserChrome = (url: string) => /\/icon\.svg(\?|$)|\/favicon\.ico(\?|$)/i.test(url);
    const imageRequests: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (isBrowserChrome(url)) return;
      if (req.resourceType() === "image" || /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(url)) {
        imageRequests.push(url);
      }
    });

    for (const path of ["/", "/muscles", "/muscles/pectoralis-major", "/equipment", "/nutrition"]) {
      await page.goto(path);
      await expect(page.locator("img")).toHaveCount(0);
    }

    expect(imageRequests, `出现了图片请求：${imageRequests.join(", ")}`).toEqual([]);
  });
});
