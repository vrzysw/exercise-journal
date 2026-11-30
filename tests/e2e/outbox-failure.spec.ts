import { expect, test } from "@playwright/test";

/**
 * 失败箱（M4-7）的端到端验收。
 *
 * 背景是 2026-11-30 那次真实事故：一条时长填 0 的记录违反数据库 check 约束，
 * 重放必然失败，而 M3-4 的队列按设计「失败永不出队」——于是页头永远「同步中…」
 * 、数据页永远「待同步 1 条」。界面在说「马上就好」，实际是「再试一万次也不会好」。
 *
 * 这里不去模拟云端（e2e 不连真库），而是**直接把一条已放弃的操作写进队列存储**，
 * 因为它才是失败箱的输入契约：能读出来、能重试、能丢弃，且丢弃不动本机记录。
 */

const OUTBOX_KEY = "exercise.outbox.v1";
const JOURNAL_KEY = "exercise.journal.v2";

const FAILED_OP = {
  id: "workout.create:w-dead:1764500000000",
  kind: "workout.create",
  targetId: "w-dead",
  payload: { log: { id: "w-dead", date: "2026-11-30", sessionName: "下肢 · 蹲" } },
  at: "2026-11-30T01:00:00.000Z",
  attempts: 5,
  nextAttemptAt: 0,
  lastError: "违反检查约束 workouts_duration_range",
  status: "failed",
  failedAt: "2026-11-30T01:00:05.000Z",
};

test("失败箱：挂起的操作逐条列出来，说清楚原因与试过几次", async ({ page }) => {
  await page.addInitScript(
    ([key, value]) => {
      window.localStorage.setItem(key, JSON.stringify(value));
    },
    [OUTBOX_KEY, { operations: [FAILED_OP] }] as const,
  );

  await page.goto("/journal/data");
  const box = page.locator("section[data-outbox-failed]");
  await expect(box).toBeVisible();
  await expect(box.locator("[data-outbox-failed-count]")).toHaveText("1 条");
  // 逐条说明：哪个动作、卡在哪、试了几次
  const item = box.locator('[data-outbox-failed-item="workout.create"]');
  await expect(item).toContainText("新建训练记录");
  await expect(item).toContainText("下肢 · 蹲");
  await expect(item).toContainText("试了 5 次");
  await expect(item).toContainText("违反检查约束");
  // 已放弃的不算「待同步」：那一块不该出现
  await expect(page.locator("section[data-outbox-panel]")).toHaveCount(0);
  // 但页头必须说：pending 归零之后如果角标只看 pending，用户就以为同步好了
  await expect(page.locator('a[data-outbox-failed="1"]:visible').first()).toContainText("同步失败 1");
});

test("失败箱：丢弃这条只放弃同步，本机记录还在", async ({ page }) => {
  await page.addInitScript(
    ([outboxKey, journalKey, op]) => {
      window.localStorage.setItem(outboxKey, JSON.stringify({ operations: [op] }));
      // 本机那条记录（队列里压着的只是「还没送出去的那一步」）
      window.localStorage.setItem(
        journalKey,
        JSON.stringify({
          version: 2,
          workouts: {
            "w-dead": {
              id: "w-dead",
              date: "2026-11-30",
              sessionName: "失败箱里的那条",
              durationMin: 60,
              notes: null,
              createdAt: "2026-11-30T01:00:00.000Z",
              updatedAt: "2026-11-30T01:00:00.000Z",
              revision: 1,
              sets: [{ id: "s1", exerciseId: "x-bench-press", reps: 8, weightKg: 60, rpe: null }],
            },
          },
          bodyMetrics: {},
          dietEntries: {},
          routines: {},
        }),
      );
    },
    [OUTBOX_KEY, JOURNAL_KEY, FAILED_OP] as const,
  );

  await page.goto("/journal/data");
  await page.locator("section[data-outbox-failed]").getByRole("button", { name: "丢弃这条" }).click();
  await expect(page.locator("section[data-outbox-failed]")).toHaveCount(0);

  // 队列真的清了
  const after = await page.evaluate((key) => window.localStorage.getItem(key), OUTBOX_KEY);
  const parsed = JSON.parse(after ?? "{}") as { operations?: unknown[] };
  expect(parsed.operations ?? []).toHaveLength(0);

  // 本机记录还在（丢弃 ≠ 删除）
  await page.goto("/journal/workout");
  await expect(page.getByText("失败箱里的那条")).toBeVisible();
});

test("失败箱：重试这条把它放回待同步，不再是「不会再试」", async ({ page }) => {
  await page.addInitScript(
    ([key, value]) => {
      window.localStorage.setItem(key, JSON.stringify(value));
    },
    [OUTBOX_KEY, { operations: [FAILED_OP] }] as const,
  );

  await page.goto("/journal/data");
  await page.locator("section[data-outbox-failed]").getByRole("button", { name: "重试这条" }).click();

  // 放回 pending：失败块消失（没有别的失败项了）
  const after = await page.evaluate((key) => window.localStorage.getItem(key), OUTBOX_KEY);
  const parsed = JSON.parse(after ?? "{}") as {
    operations?: { status?: string; failedAt?: string | null; nextAttemptAt?: number }[];
  };
  const [op] = parsed.operations ?? [];
  expect(op?.status).toBe("pending");
  expect(op?.failedAt).toBeNull();
  expect(op?.nextAttemptAt).toBe(0);
  await expect(page.locator("section[data-outbox-failed]")).toHaveCount(0);
});


