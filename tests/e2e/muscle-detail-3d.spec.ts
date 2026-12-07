import { expect, test } from "@playwright/test";

/**
 * 详情页嵌入版 3D：
 *  - 只在高亮当前这块肌肉时加载；
 *  - 滚到解剖台之前不请求 GLB（首屏预算不被 1.2 MB 模型拖累）；
 *  - 滚进来之后只请求一次，并把选中状态交给 URL 之外的 props。
 */
test("肌肉详情页嵌入 3D：滚动才加载，默认高亮当前肌肉", async ({ page }) => {
  const modelRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/models/muscles.glb")) modelRequests.push(request.url());
  });

  await page.goto("/muscles/latissimus-dorsi");

  const embed = page.locator("[data-muscle-3d-embed]");
  await expect(embed).toBeVisible();
  await expect(embed.locator("[data-atlas-3d-focus]")).toHaveCount(1);

  expect(modelRequests).toHaveLength(0);

  await embed.scrollIntoViewIfNeeded();
  const stage = embed.locator("[data-atlas-3d-focus]");
  await expect(stage).toHaveAttribute("data-atlas-3d-phase", "ready", { timeout: 20_000 });
  await expect(stage).toHaveAttribute("data-atlas-3d-focus", "latissimus-dorsi");
  expect(modelRequests).toHaveLength(1);
});
