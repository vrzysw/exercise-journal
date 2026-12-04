import { existsSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { parseSessionCookie } from "../../src/lib/session-cookie";

/**
 * M7-4：把「打开页面 0 次鉴权请求」变成断言。
 *
 * 为什么值得单独守：`getUser()` 会在页面挂载时发 `GET /auth/v1/user`。
 * 一次导航多一次往返，手机上是实打实的延迟；而且它一旦失败，
 * 界面可能误判「没登录」把人切回本机模式（M3-4 踩过）。
 *
 * 与 cloud.spec 同样的门槛：需要 `CLOUD_E2E_BASE` + 一次手工登录存下的
 * `tests/e2e/.auth/state.json`，缺一个就 skip，不假装通过。
 */

const BASE = process.env.CLOUD_E2E_BASE?.replace(/\/$/, "");
const AUTH_STATE = path.join(__dirname, ".auth", "state.json");
const ready = Boolean(BASE) && existsSync(AUTH_STATE);

test.describe("登录态下的鉴权请求（M7-4）", () => {
  test.skip(
    !ready,
    "未准备：需要 CLOUD_E2E_BASE 且先跑 `npm run auth:state` 登录一次（见 docs/17 #29）",
  );

  test.use({ baseURL: BASE, storageState: ready ? AUTH_STATE : undefined });

  // 与 cloud.spec 一样：跑完把最新 cookie 写回，别把一次一换的 refresh token 用废。
  test.afterEach(async ({ context }) => {
    const state = await context.storageState();
    if (!parseSessionCookie(state.cookies)) return;
    await context.storageState({ path: AUTH_STATE });
  });

  test("翻四个页面，/auth/v1/* 请求为 0", async ({ page }) => {
    const authRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/auth/v1/")) {
        authRequests.push(`${request.method()} ${request.url()}`);
      }
    });

    for (const route of ["/", "/journal", "/journal/body", "/journal/progress"]) {
      await page.goto(route);
      await page.waitForLoadState("load");
    }

    /*
     * 这里必须给一个观察窗：supabase-js 的自动刷新是定时器触发的，
     * 断言「没有请求」等于断言「在这段窗口内没有请求」。
     * 1 秒足够覆盖一次挂载期检查，又不至于让用例变慢。
     */
    await page.waitForTimeout(1000);

    expect(
      authRequests,
      `有会话时不该再发鉴权请求，但抓到了：\n${authRequests.join("\n")}`,
    ).toEqual([]);
  });
});
