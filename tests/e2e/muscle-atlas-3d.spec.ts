import { expect, test } from "@playwright/test";

/**
 * M9-9 / M9-11 / M9-13：三维解剖台的硬约束。
 *
 * 1. **进视口才下载**：手机首屏不该为一个 MB 级的模型付流量；
 * 2. **没有 WebGL 也要活**：给一句人话，而不是白屏 + 控制台红字；
 * 3. **选中的 slug 只有一个来源**：URL 的 `?focus=`，模式/视角按钮不能把它冲掉；
 * 4. **部位 = 整组**：输入「背」回车要整组点亮，点 chip 同理；
 * 5. **骨架动作**：动作按钮只切姿势，不能动选中状态。
 */

test("手机首屏不下载模型，滚到解剖台才请求一次", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });

  const modelRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("muscles.glb")) modelRequests.push(request.url());
  });

  await page.goto("/muscles/atlas");
  const stage = page.locator("[data-atlas-3d]");
  await expect(stage).toBeVisible();

  // 还没有滚到解剖台，一个字节都不该请求
  await page.waitForTimeout(1_500);
  expect(modelRequests).toHaveLength(0);

  await stage.scrollIntoViewIfNeeded();
  await expect(stage).toHaveAttribute("data-atlas-3d-phase", "ready", { timeout: 45_000 });
  expect(modelRequests).toHaveLength(1);
  await expect(page.locator("[data-atlas-3d] canvas")).toBeVisible();
});

test("禁掉 WebGL 时给兜底提示，不白屏", async ({ page }) => {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype as unknown as {
      getContext: (this: HTMLCanvasElement, contextId: string, ...rest: unknown[]) => unknown;
    };
    const original = proto.getContext;
    proto.getContext = function patched(
      this: HTMLCanvasElement,
      contextId: string,
      ...rest: unknown[]
    ) {
      if (contextId === "webgl" || contextId === "webgl2") return null;
      return original.call(this, contextId, ...rest);
    };
  });

  await page.goto("/muscles/atlas?focus=pectoralis-major");
  const stage = page.locator("[data-atlas-3d]");
  await expect(stage).toHaveAttribute("data-atlas-3d-phase", "unsupported", { timeout: 20_000 });
  await expect(page.getByText("没有可用的 WebGL")).toBeVisible();
});

test("选中走 URL，切模式不丢选中", async ({ page }) => {
  await page.goto("/muscles/atlas?focus=latissimus-dorsi");
  const stage = page.locator("[data-atlas-3d]");
  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute("data-atlas-3d-phase", "ready", { timeout: 45_000 });
  await expect(stage).toHaveAttribute("data-atlas-3d-focus", "latissimus-dorsi");
  // 选中后自动切到透视，才看得见里面的肌肉
  await expect(stage).toHaveAttribute("data-atlas-3d-mode", "xray");

  await page.locator('[data-atlas-3d-mode-button="muscles"]').click();
  await expect(stage).toHaveAttribute("data-atlas-3d-mode", "muscles");
  await expect(stage).toHaveAttribute("data-atlas-3d-focus", "latissimus-dorsi");

  await page.locator('[data-atlas-3d-mode-button="skin"]').click();
  await expect(stage).toHaveAttribute("data-atlas-3d-mode", "skin");

  await page.locator("[data-atlas-3d-clear]").click();
  await expect(page).toHaveURL(/\/muscles\/atlas$/);
  await expect(stage).toHaveAttribute("data-atlas-3d-focus", "none");
});

test("输入锻炼部位回车，整组一起高亮", async ({ page }) => {
  await page.goto("/muscles/atlas");
  const search = page.locator('input[placeholder*="肌肉名"]');
  await search.click();
  await search.type("背", { delay: 60 });
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\?group=back/);
  const stage = page.locator("[data-atlas-3d]");
  await expect(stage).toHaveAttribute("data-atlas-3d-phase", "ready", { timeout: 45_000 });
  await expect(stage).toHaveAttribute("data-atlas-3d-focus", "none");
  expect(Number(await stage.getAttribute("data-atlas-3d-group"))).toBeGreaterThan(3);
});

test("部位 chip 与骨架动作开关都能用", async ({ page }) => {
  await page.goto("/muscles/atlas");
  await page.locator('[data-muscle-group="chest"]').click();
  await expect(page).toHaveURL(/\?group=chest/);
  const stage = page.locator("[data-atlas-3d]");
  await expect(stage).toHaveAttribute("data-atlas-3d-phase", "ready", { timeout: 45_000 });
  expect(Number(await stage.getAttribute("data-atlas-3d-group"))).toBeGreaterThan(3);

  await expect(stage).toHaveAttribute("data-atlas-3d-pose", "rest");
  await page.locator("[data-atlas-3d-pose-button]").click();
  await expect(stage).toHaveAttribute("data-atlas-3d-pose", "demo");
  await page.locator("[data-atlas-3d-pose-button]").click();
  await expect(stage).toHaveAttribute("data-atlas-3d-pose", "rest");
});
