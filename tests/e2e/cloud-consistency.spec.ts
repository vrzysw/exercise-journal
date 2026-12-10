import { existsSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { parseSessionCookie } from "../../src/lib/session-cookie";

/**
 * 云端一致性冒烟（P2，2026-12-10）。
 *
 * 目的：证明「云端写进去的东西，进度页真的读得到」——读回走的是
 * listWorkouts / listWorkoutDates / 聚合（本地或 RPC 回退）这条链，
 * 不是本机 localStorage 的假象。
 *
 * 为什么默认跳过：需要真登录会话（CLOUD_E2E_BASE + 先跑一次 `npm run auth:state`），
 * CI 里不发真邮件。两个前提缺一个就 skip，不假装通过。
 *
 * 明确边界：这条只证明「写→读→删」的端到端一致；
 * exercise_summary 与 reps*weight 的数值一致性仍由单测
 * tests/unit/exercise-aggregates.test.ts 和 docs/30 §10 的人工对账负责。
 */

const BASE = process.env.CLOUD_E2E_BASE?.replace(/\/$/, "");
const AUTH_STATE = path.join(__dirname, ".auth", "state.json");
const hasAuth = existsSync(AUTH_STATE);
const ready = Boolean(BASE) && hasAuth;

test.describe("云端一致性（真会话，手动准备）", () => {
  test.skip(!ready, "未准备：需要 CLOUD_E2E_BASE 且先跑 `npm run auth:state` 登录一次");

  test.use({ baseURL: BASE, storageState: hasAuth ? AUTH_STATE : undefined });

  test.afterEach(async ({ context }) => {
    const state = await context.storageState();
    const session = parseSessionCookie(state.cookies);
    if (!session) return;
    await context.storageState({ path: AUTH_STATE });
  });

  test("记一条 120 kg → 本周回顾/纪录墙读到 → 删除后列表里没有", async ({ page }) => {
    const session = `云端一致性 ${Date.now()}`;

    await page.goto("/journal/new");
    await page.getByPlaceholder("下肢 · 蹲").fill(session);
    const weights = page.getByLabel("重量 kg");
    await weights.first().fill("120");
    await page.getByRole("button", { name: /保存这次训练/ }).click();
    await expect(page).toHaveURL(/\/journal\/workout\//);
    const detailUrl = page.url();

    await page.goto("/journal/progress");
    await expect(page.locator("[data-weekly-review]")).toContainText("训练次数");
    await expect(page.locator("[data-weekly-note]")).toContainText("上周同期");
    await expect(
      page.locator("[data-record-row]").filter({ hasText: "120" }).first(),
    ).toBeVisible();

    await page.goto(detailUrl);
    await page.getByRole("button", { name: "删除这条记录" }).click();
    await page.getByRole("button", { name: "确认删除" }).click();
    await expect(page.getByRole("link", { name: session, exact: true })).toHaveCount(0);
  });
});
