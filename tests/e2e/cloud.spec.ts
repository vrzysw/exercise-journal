import { existsSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { parseSessionCookie } from "../../src/lib/session-cookie";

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

  /**
   * 跑完把**最新的** cookie 写回去。
   *
   * 为什么：Supabase 的 refresh token 一次一换。用例跑一场，浏览器里的会话已经被轮换过，
   * 而 state.json 还停在跑之前那一版——下一场就直接 `refresh_token_already_used`，
   * 被迫再手工登录。所以每场结束把 context 的现状存回原处（只在真有会话时才写，
   * 免得某场「登出」类的用例把文件写成空的）。
   */
  test.afterEach(async ({ context }) => {
    const state = await context.storageState();
    const session = parseSessionCookie(state.cookies);
    if (!session) return;
    await context.storageState({ path: AUTH_STATE });
  });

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

    /**
     * 守门：云端模式的列表只能显示云端数据。
     *
     * 2026-11-30 的真 bug —— `useJournal` 的读取抢在 `initJournalMode()` 之前跑，
     * 用默认的本机适配器读了一次且再不重读，于是云端模式下列表显示三条示例训练，
     * 写入却真的进了云端（点进去「这条记录不存在」）。这条断言就是那次事故的墓碑：
     * 示例训练的主题是「下肢 · 蹲 / 上肢 · 推 / 上肢 · 拉」，云端模式下一个都不该出现。
     */
    await page.goto("/journal/workout");
    await expect(page.locator('[data-account-mode="remote"]').first()).toBeVisible();
    await expect(page.locator("table[data-workout-table]")).toBeVisible();
    for (const demo of ["下肢 · 蹲", "上肢 · 推", "上肢 · 拉"]) {
      await expect(page.locator("table[data-workout-table] tr", { hasText: demo })).toHaveCount(0);
    }
  });

  /**
   * M3-5 的**只读**验收：迁移卡片在真会话下能读云端现状、给出判定。
   *
   * 为什么只读：这套用例跑的是真账号。点「确认替换」会把云端清成「本机这 5 条」，
   * 那是不可逆的数据损失，测试不该有这种权力。所以这里只验「闸有没有立起来」：
   *   · 卡片能出现（说明云端模式 + 本机有记录）；
   *   · 判定落在 `replace` 或 `empty` 上，且都是**人话 + 数字**，不是直接给一键按钮；
   *   · `replace` 时必须先给「我知道会替换，继续」，点它之前队列/数据不能被动过。
   * 「本机 5 条 → 云端 5 条、id 不变、再搬不翻倍」这一步由人在自己的账号上手动走一次，
   * 结论回填 `docs/11` 的 M3-5（见 `docs/07` §8.13 的覆盖边界）。
   */
  test("M3-5 闸：真会话下迁移卡片读得出云端现状，且不会一键替换", async ({ page }) => {
    const stamp = Date.now();
    const localStore = {
      version: 2,
      workouts: Object.fromEntries(
        Array.from({ length: 5 }, (_, i) => {
          const id = `w-m35-${stamp}-${i}`;
          const date = `2026-11-0${i + 1}`;
          return [
            id,
            {
              id,
              date,
              sessionName: `迁移验收 ${i + 1}`,
              durationMin: 45,
              note: null,
              sets: [{ id: `${id}-s1`, exerciseId: "x-bench-press", reps: 8, weightKg: 40 + i, rpe: null }],
              createdAt: `${date}T09:00:00.000Z`,
              updatedAt: `${date}T09:00:00.000Z`,
              revision: 1,
            },
          ];
        }),
      ),
      dietEntries: {},
      bodyMetrics: {},
      routines: {},
    };

    // 本机先摆好 5 条（云端模式下列表读的是云端，只有迁移卡片看本机）
    await page.addInitScript(([key, store]) => {
      window.localStorage.setItem(key, store);
    }, ["exercise.journal.v2", JSON.stringify(localStore)] as const);

    await page.goto("/journal/data");
    await expect(page.locator('[data-account-mode="remote"]').first()).toBeVisible();
    const card = page.locator("[data-migrate-conflict], [data-migrate-cloud]").first();
    await expect(card).toBeVisible();

    if (await page.locator("[data-migrate-conflict]").isVisible()) {
      // 云端非空：必须先亮数字，再要求二次确认
      await expect(page.locator("[data-migrate-diff]")).toBeVisible();
      await expect(page.locator("[data-migrate-replace]")).toBeVisible();
      await expect(page.locator("[data-migrate-replace-confirm]")).toHaveCount(0);
      await expect(page.locator("[data-migrate-open-data]")).toBeVisible();
      // 只读：到这里就停，不点替换（那会清空真库）
    } else {
      // 云端是空的：允许一键，但必须说清「先把这 N 条存成备份」
      await expect(page.locator("[data-migrate-start]")).toBeVisible();
      await expect(card).toContainText("备份");
    }
  });

  /**
   * docs/17 #7：断网链路的**完整**自动验收（真会话）。
   *
   * 演练的是 M3-4 那次真机事故的同一条路径：
   *   断网 → 记一笔（走队列、本机留乐观记录）→ 页头出现「待同步 1」→ 联网自动重放 → 清零 → 记录在云端。
   *
   * 为什么放在真会话里：队列引擎只在云端模式启动（`startSync` 由模式初始化触发），
   * 本机模式根本没有这条链路——用本机模式「测通」等于什么都没测。
   *
   * 注意：`context.setOffline(true)` 只影响这个 context，不碰真网络；收尾要把那条记录删掉。
   */
  test("断网记的一笔：进队列 → 联网自动补 → 云端能读到", async ({ page, context }) => {
    const session = `断网补充 ${Date.now()}`;

    // 先在线打开页面，确认模式是云端（队列引擎这时才启动）
    await page.goto("/journal/new");
    await expect(page.locator('[data-account-mode="remote"]').first()).toBeVisible();

    // 断网：填表、保存
    await context.setOffline(true);
    await page.getByPlaceholder("下肢 · 蹲").fill(session);
    await page.getByLabel("重量 kg").first().fill("37");
    await page.getByRole("button", { name: /保存这次训练/ }).click();

    // 1) 页头角标说「待同步 1」（不是「保存失败」——断网不该丢数据）
    const pending = page.locator("[data-outbox-pending]").first();
    await expect(pending).toBeVisible({ timeout: 15_000 });
    await expect(pending).toContainText("待同步");

    // 2) 本机留了乐观记录：列表里能看见这条（离线也不许丢）
    await page.goto("/journal/workout");
    await expect(page.locator("table[data-workout-table]")).toBeVisible();
    await expect(page.locator("table[data-workout-table] tr", { hasText: session })).toHaveCount(1);

    // 3) 联网：引擎的 online 监听会自动重放，角标清零
    await context.setOffline(false);
    await expect(page.locator("[data-outbox-pending]")).toHaveCount(0, { timeout: 60_000 });

    // 4) 刷新一次再从云端读：这次数据只能来自 Supabase
    await page.reload();
    await expect(page.locator("table[data-workout-table] tr", { hasText: session })).toHaveCount(1);

    // 收尾：删掉，别在真库里留测试数据
    await page.locator("table[data-workout-table] tr", { hasText: session }).getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(session);
    await page.getByRole("button", { name: /删除这条记录/ }).click();
    await page.getByRole("button", { name: /确认删除/ }).click();
    await expect(page.locator('[role="status"]').filter({ hasText: "秒内可撤销" })).toBeVisible();
  });
});
