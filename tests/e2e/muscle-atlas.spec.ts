import { expect, test } from "@playwright/test";

/**
 * M9-7「搜索与信息壳」e2e。
 *
 * 只验三件用户真会做的事：
 * ① 输入「背阔」→ 选中 → 视角自动切到背面、高亮背肌群、信息卡出现「背阔肌」；
 * ② 全键盘能完成搜索与切面（↑↓ + Enter，Tab 到视图器后 ← →）；
 * ③ prefers-reduced-motion 下切面没有过渡动画。
 *
 * 不在这里验 axe / 预算：那两条在各自的总门禁用例里，避免重复。
 */

test.describe("肌肉图谱 /muscles/atlas", () => {
  test("搜索「背阔」并选中：自动切到背面且高亮背肌群", async ({ page }) => {
    await page.goto("/muscles/atlas", { waitUntil: "domcontentloaded" });

    const search = page.locator("[data-muscle-search]");
    await expect(search).toHaveAttribute("data-hydrated", "true");

    // 初始没有选中：高亮为 none，视角是正面。
    const viewer = page.locator("[data-atlas-viewer]");
    await expect(viewer).toHaveAttribute("data-atlas-view", "front");
    await expect(viewer).toHaveAttribute("data-highlight", "none");

    await page.getByLabel("搜索肌肉").fill("背阔");

    const option = page.locator('[data-muscle-option="latissimus-dorsi"]');
    await expect(option).toBeVisible();
    await expect(option).toContainText("背阔肌");

    // 输入框仍聚焦：Enter 选当前高亮项。
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/muscles\/atlas\?focus=latissimus-dorsi$/);
    await expect(viewer).toHaveAttribute("data-atlas-view", "back");
    await expect(viewer).toHaveAttribute("data-highlight", "back");

    const info = page.locator('[data-muscle-info="latissimus-dorsi"]');
    await expect(info).toContainText("背阔肌");
    await expect(info).toContainText("主要功能");
    await expect(info).toContainText("主发力动作");

    // 视角按钮同步 aria-pressed，读屏能听出当前面。
    await expect(
      page.locator('[data-atlas-view-button="back"]'),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("全键盘：↑↓ + Enter 选中，Tab 到视图器后用方向键切面", async ({ page }) => {
    await page.goto("/muscles/atlas", { waitUntil: "domcontentloaded" });
    const search = page.locator("[data-muscle-search]");
    await expect(search).toHaveAttribute("data-hydrated", "true");

    await page.getByLabel("搜索肌肉").focus();
    await page.keyboard.type("背阔");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");

    const viewer = page.locator("[data-atlas-viewer]");
    await expect(viewer).toHaveAttribute("data-highlight", "back");

    // 不用鼠标：从输入框 Tab 到视图器（中间可能有结果链接与三维台的控制按钮）。
    // 3D 解剖台上线后多了「皮肤/透视/肌肉/自动旋转/全屏」几颗按钮，10 次不够；
    // 上限放到 30 仍然能抓住「视图器被键盘困在角落」这类回归。
    let reachedViewer = false;
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press("Tab");
      const isViewer = await viewer.evaluate((el) => el === document.activeElement);
      if (isViewer) {
        reachedViewer = true;
        break;
      }
    }
    expect(reachedViewer, "30 次 Tab 之内应该能走到三视图视图器").toBe(true);

    // 背面 → ← 切到侧面。
    await page.keyboard.press("ArrowLeft");
    await expect(viewer).toHaveAttribute("data-atlas-view", "side");
    await page.keyboard.press("ArrowRight");
    await expect(viewer).toHaveAttribute("data-atlas-view", "back");
  });

  test("prefers-reduced-motion：直接切面，没有过渡动画", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/muscles/atlas?focus=latissimus-dorsi", {
      waitUntil: "domcontentloaded",
    });

    const viewer = page.locator("[data-atlas-viewer]");
    await expect(viewer).toHaveAttribute("data-hydrated", "true");
    await expect(viewer).toHaveAttribute("data-atlas-view", "back");

    const stage = page.locator("[data-atlas-stage]");
    const motion = await stage.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        property: style.transitionProperty,
        duration: style.transitionDuration,
      };
    });

    // motion-reduce:transition-none 把属性置为 none；全局降级又把时长压到 0.01ms。
    expect(motion.property).toBe("none");
    for (const part of motion.duration.split(",")) {
      expect(Number.parseFloat(part.trim())).toBeLessThan(0.001);
    }
  });
});
