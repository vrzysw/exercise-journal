import { expect, test } from "@playwright/test";

/**
 * 离线写入的单条提示（docs/17 #30）＋ 训练列表的真表格（#25）。
 *
 * #30 的场景：断网时记一笔，界面跳回详情页，一切看起来都成功了——其实那条只在本机。
 * 页头的「待同步 n 条」说的是**队列里总共几条**，用户此刻关心的是**眼前这一条**。
 * 所以详情页要单独说一句，列表里也要有标记。
 */

const OUTBOX_KEY = "exercise.outbox.v1";
const JOURNAL_KEY = "exercise.journal.v2";

const JOURNAL = {
  version: 2,
  workouts: {
    "w-queued": {
      id: "w-queued",
      date: "2026-11-30",
      sessionName: "离线记的那条",
      durationMin: 45,
      notes: null,
      createdAt: "2026-11-30T01:00:00.000Z",
      updatedAt: "2026-11-30T01:00:00.000Z",
      revision: 1,
      sets: [
        { id: "s1", exerciseId: "x-bench-press", reps: 8, weightKg: 60, rpe: null },
        { id: "s2", exerciseId: "x-bench-press", reps: 8, weightKg: 60, rpe: null },
      ],
    },
  },
  bodyMetrics: {},
  dietEntries: {},
  routines: {},
};

function operation(status: "pending" | "failed") {
  return {
    id: `workout.create:w-queued:1764500000000`,
    kind: "workout.create",
    targetId: "w-queued",
    payload: { log: { id: "w-queued", date: "2026-11-30", sessionName: "离线记的那条" } },
    at: "2026-11-30T01:00:00.000Z",
    attempts: status === "failed" ? 5 : 1,
    nextAttemptAt: 0,
    lastError: status === "failed" ? "违反检查约束 workouts_duration_range" : null,
    status,
    failedAt: status === "failed" ? "2026-11-30T01:00:05.000Z" : null,
  };
}

async function seed(page: import("@playwright/test").Page, status: "pending" | "failed" | "none") {
  await page.addInitScript(
    ([journalKey, outboxKey, journal, ops]) => {
      window.localStorage.setItem(journalKey, JSON.stringify(journal));
      if (ops !== null) window.localStorage.setItem(outboxKey, JSON.stringify({ operations: ops }));
    },
    [JOURNAL_KEY, OUTBOX_KEY, JOURNAL, status === "none" ? null : [operation(status)]] as const,
  );
}

test("离线记的那条：详情页说清楚「还没上传」，列表里有标记", async ({ page }) => {
  await seed(page, "pending");

  await page.goto("/journal/workout/w-queued");
  const notice = page.locator('[data-queued-state="pending"]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("这一条还没上传到云端");
  await expect(notice).toContainText("联网后会自动补上去");
  await expect(notice.getByRole("link", { name: /看同步队列/ })).toHaveAttribute(
    "href",
    "/journal/data",
  );

  await page.goto("/journal/workout");
  await expect(page.locator('tr[data-workout-row] [data-queued-chip="pending"]')).toBeVisible();
});

test("上传失败的这条：详情页换成「没能上传」，并指路数据页", async ({ page }) => {
  await seed(page, "failed");

  await page.goto("/journal/workout/w-queued");
  const notice = page.locator('[data-queued-state="failed"]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("这一条没能上传到云端");
  await expect(notice).toContainText("本机这条记录还在");

  await page.goto("/journal/workout");
  await expect(page.locator('tr[data-workout-row] [data-queued-chip="failed"]')).toBeVisible();
});

test("队列里没有它时不显示任何提示（别把正常状态也说成有问题）", async ({ page }) => {
  await seed(page, "none");

  await page.goto("/journal/workout/w-queued");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("离线记的那条");
  await expect(page.locator("[data-queued-state]")).toHaveCount(0);

  await page.goto("/journal/workout");
  await expect(page.locator("[data-queued-chip]")).toHaveCount(0);
});

test("训练列表是张真表：列头有 scope，标题是行头", async ({ page }) => {
  await seed(page, "none");

  await page.goto("/journal/workout");
  const table = page.locator("table[data-workout-table]");
  await expect(table).toBeVisible();

  // 列头 7 个，且每个都绑定列语义（读屏才知道「第 5 列是总容量」）
  const headCells = table.locator("thead th");
  await expect(headCells).toHaveCount(7);
  await expect(headCells.nth(0)).toHaveAttribute("scope", "col");
  await expect(headCells.nth(4)).toHaveText("总容量");

  // 第一列是日期、第二列是行头（th scope="row"）——主题就是这一行的名字
  const row = table.locator("tr[data-workout-row]").first();
  await expect(row.locator('th[scope="row"]')).toContainText("离线记的那条");
  await expect(row.locator("td").first()).toContainText("11月30日");

  // 表格容器可聚焦：键盘用户能横向滚动，而不是被卡在屏幕外
  const scroller = page.locator('[role="group"][aria-label*="训练记录表"]');
  await expect(scroller).toHaveAttribute("tabindex", "0");
});
