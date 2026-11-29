import { existsSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

/**
 * 云端模式的真会话用例（docs/17 #29 的 A 方案）。
 *
 * 为什么默认跳过：
 *  - 登录要人点邮件里的魔法链接，CI 里不该发真邮件、更不该伪造登录态
 *    （伪造 cookie 只能证明「我会伪造」，证明不了流程通）；
 *  - 所以这里的策略是**手工准备一次、之后复用**：
 *      $env:CLOUD_E2E_BASE='http://localhost:3000'
 *      npm run auth:state      # 登录一次，存 localStorage 到 tests/e2e/.auth/state.json
 *      $env:CLOUD_E2E_BASE='http://localhost:3000'
 *      npx playwright test tests/e2e/cloud.spec.ts
 *  - 两个前提缺一个就 `test.skip`，不假装通过。
 *
 * 注意 origin 必须与登录时的 origin 一致（localStorage 按站点隔离）；
 * 所以这里用 `CLOUD_E2E_BASE` 显式指定，而不是复用默认的 3100。
 */

const BASE = process.env.CLOUD_E2E_BASE?.replace(/\/$/, "");
const AUTH_STATE = path.join(__dirname, ".auth", "state.json");
const hasAuth = existsSync(AUTH_STATE);
const ready = Boolean(BASE) && hasAuth;

test.describe("云端模式（真会话，手动准备）", () => {
  test.skip(
    !ready,
    "未准备：需要 CLOUD_E2E_BASE 且先跑 `npm run auth:state` 登录一次（见 docs/17 #29）",
  );

  test.use({ baseURL: BASE, storageState: hasAuth ? AUTH_STATE : undefined });

  test("已登录：页头显示邮箱，记的一笔写到云端并能读回", async ({ page }) => {
    const session = `云端 E2E ${Date.now()}`;

    await page.goto("/journal");
    await expect(page.locator('[data-account-mode="remote"]').first()).toBeVisible();

    await page.goto("/journal/new");
    await page.getByPlaceholder("下肢 · 蹲").fill(session);
    await page.getByLabel("重量 kg").first().fill("42");
    await page.getByRole("button", { name: /保存这次训练/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(session);

    // 刷新一次：数据只能来自云端（本机 localStorage 在这次刷新前没写过这条）
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(session);
    await expect(page.getByText("42 kg").first()).toBeVisible();

    // 收尾：删掉这条，别把测试数据留在真库里
    await page.getByRole("button", { name: /删除这条记录/ }).click();
    await page.getByRole("button", { name: /确认删除/ }).click();
    await expect(page.locator('[role="status"]').filter({ hasText: "秒内可撤销" })).toBeVisible();
  });
});
