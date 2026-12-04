import path from "node:path";
import { existsSync } from "node:fs";

import { expect, test } from "@playwright/test";

/**
 * M5-5 的真机验收：网络慢到离谱时，提示条会亮；它只占文档流，不遮表单。
 *
 * 为什么这条单独一份、且要云端环境：本机模式（localStorage）根本不出网络请求，
 * 拿不到「连续 3 次慢」。只有云端模式会打 `/rest/v1/*`，才谈得上延迟。
 * 所以和 cloud.spec.ts 一样，缺 `CLOUD_E2E_BASE` 或登录态就 skip，不假装通过。
 */

const BASE = process.env.CLOUD_E2E_BASE?.replace(/\/$/, "");
const AUTH_STATE = path.join(__dirname, ".auth", "state.json");
const ready = Boolean(BASE) && existsSync(AUTH_STATE);

test.describe("网络慢的提示（云端，手动准备）", () => {
  test.skip(
    !ready,
    "未准备：需要 CLOUD_E2E_BASE 且先跑 `npm run auth:state` 登录一次（同 cloud.spec.ts）",
  );

  test.use({ baseURL: BASE, storageState: existsSync(AUTH_STATE) ? AUTH_STATE : undefined });

  test("连续 3 次读超过阈值 → 提示出现，且没有盖住表单", async ({ page }) => {
    // 只延迟读请求：写请求不拖，避免影响登录态刷新
    await page.route("**/rest/v1/**", async (route) => {
      if (route.request().method() === "GET") {
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      await route.continue();
    });

    await page.goto("/journal");

    const notice = page.locator("[data-network-notice]");
    await expect(notice).toBeVisible({ timeout: 20_000 });
    await expect(notice).toContainText("网络有点慢");

    // 不遮表单：提示的高度应参与布局，日志页的主内容仍在它下面可见
    const noticeBox = await notice.boundingBox();
    const heading = page.getByRole("heading", { level: 1 });
    const headingBox = await heading.boundingBox();
    expect(noticeBox).not.toBeNull();
    expect(headingBox).not.toBeNull();
    expect(headingBox!.y).toBeGreaterThan(noticeBox!.y);
  });
});
