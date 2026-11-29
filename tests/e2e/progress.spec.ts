import { expect, test, type Page } from "@playwright/test";

/**
 * M4-6 端到端验收：训练进度。
 *
 * 三条要证明的事：
 * ① **示例数据不算数**——注入一条 200 kg 的 `demo-1` 训练，最大重量绝不能变成 200；
 * ② 动作详情页的「你的记录」是把同一动作的各次并排算的，数值与手算一致；
 * ③ 进度页真把动作汇总成表，且空库时说的是「还没有记录」而不是编一堆 0。
 *
 * 数据直接写进 localStorage 的 v2 store（形状与 `journal-storage.ts` 的 coerce 一致），
 * 比点 UI 记三次快得多，也更能锁定「日期 + 组次」这个输入。
 *
 * 日期一律用「今天往前推 N 天」算：12 周柱图窗口是活的，写死 2026-11-03 这种日期
 * 会在窗口滑过去之后天然失败（那不是 bug，是测试写错了）。
 */

const KEY = "exercise.journal.v2";

interface SeedSet {
  exerciseId: string;
  reps: number;
  weightKg: number;
}

/** 今天往前 n 天的本地日期（YYYY-MM-DD） */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** 表格里显示的日期形状：2026.11.24 */
function dotted(iso: string): string {
  return iso.replace(/-/g, ".");
}

/** 「最近几次」里显示的形状：11月24日 */
function cnDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(m)}月${Number(d)}日`;
}

function workout(
  id: string,
  date: string,
  sets: SeedSet[],
  epoch: number,
): Record<string, unknown> {
  const at = new Date(`${date}T09:00:00.000Z`).toISOString();
  return {
    id,
    date,
    sessionName: `M4-6 ${id}`,
    sets,
    durationMin: 60,
    note: null,
    // createdAt 在同一毫秒会让「同日谁更早」不可判：故意错开，锁住排序口径
    createdAt: new Date(`${date}T09:00:0${epoch}.000Z`).toISOString(),
    updatedAt: at,
    revision: 1,
  };
}

async function seed(page: Page, workouts: Record<string, unknown>[]): Promise<void> {
  const payload = {
    version: 2,
    workouts: Object.fromEntries(workouts.map((w) => [w.id as string, w])),
    dietEntries: {},
    bodyMetrics: {},
    routines: {},
  };
  await page.addInitScript(
    ([key, json]) => {
      window.localStorage.setItem(key as string, json as string);
    },
    [KEY, JSON.stringify(payload)],
  );
}

const D1 = daysAgo(27);
const D2 = daysAgo(18);
const D3 = daysAgo(6);

const THREE_SESSIONS = [
  workout("w-1", D1, [
    { exerciseId: "x-bench-press", reps: 8, weightKg: 60 },
    { exerciseId: "x-bench-press", reps: 8, weightKg: 60 },
    { exerciseId: "x-bench-press", reps: 6, weightKg: 65 },
  ], 1),
  workout("w-2", D2, [
    { exerciseId: "x-bench-press", reps: 5, weightKg: 75 },
    { exerciseId: "x-bench-press", reps: 5, weightKg: 75 },
  ], 2),
  workout("w-3", D3, [
    { exerciseId: "x-bench-press", reps: 3, weightKg: 85 },
    { exerciseId: "x-bench-press", reps: 8, weightKg: 70 },
  ], 3),
  // 示例数据：id 以 demo- 开头，任何统计都必须把它剔掉
  workout("demo-1", daysAgo(5), [{ exerciseId: "x-bench-press", reps: 1, weightKg: 200 }], 4),
];

test("动作详情「你的记录」：只算自己的，数值与手算一致，示例数据被剔除", async ({ page }) => {
  await seed(page, THREE_SESSIONS);
  await page.goto("/exercises/bench-press");

  const block = page.locator("[data-exercise-records]");
  await expect(block).toHaveAttribute("data-exercise-records", "3");

  // 最大重量＝85（不是示例里的 200）；记那次是 3 次
  const maxWeight = page.locator('[data-record="max-weight"]');
  await expect(maxWeight).toContainText("85");
  await expect(maxWeight).toContainText("× 3 次");

  // 最佳单组容量＝70×8＝560；1RM＝85×(1+3/30)＝93.5
  await expect(page.locator('[data-record="best-set"]')).toContainText("560");
  await expect(page.locator('[data-record="one-rm"]')).toContainText("93.5");

  // 头部小字：3 次 · 7 组 · 2915 kg 累计（480+480+390+375+375+255+560）
  await expect(block).toContainText("3 次 · 7 组 · 2915 kg 累计");

  // 「最近几次」按日期倒序，三次都在
  const recent = block.locator("li");
  await expect(recent).toHaveCount(3);
  await expect(recent.first()).toContainText(cnDate(D3));
  await expect(block).not.toContainText("200");
});

test("动作详情「你的记录」：没记过时说实话（不拿示例凑数）", async ({ page }) => {
  await seed(page, [THREE_SESSIONS[3]]); // 只有那条 demo-1
  await page.goto("/exercises/bench-press");

  const block = page.locator("[data-exercise-records]");
  await expect(block).toHaveAttribute("data-exercise-records", "0");
  await expect(block).toContainText("还没有记过");
  await expect(block).toContainText("示例训练里出现过 1 次");
});

test("进度页：按动作汇总成表，数字与动作详情一致", async ({ page }) => {
  await seed(page, THREE_SESSIONS);
  await page.goto("/journal/progress");

  const table = page.locator("[data-progress-table]");
  await expect(table).toBeVisible();

  // 只有一个练过的动作（示例那条不算）
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(1);
  const row = rows.first();
  await expect(row).toContainText("杠铃卧推");
  await expect(row).toContainText(dotted(D3));
  await expect(row).toContainText("3"); // 练了几次
  await expect(row).toContainText("85 kg");
  await expect(row).toContainText("8 次");
  await expect(row).toContainText("2.9 吨");

  // 12 周的柱子是 12 根（不含示例那条）
  await expect(page.locator("[data-weekly-weeks]")).toHaveAttribute("data-weekly-weeks", "12");
  await expect(page.locator("[data-weekly-weeks]")).toContainText("共 3 次");
});

test("进度页：空库只说还没有记录，不编「最多一周 1 次」", async ({ page }) => {
  await page.goto("/journal/progress");
  await expect(page.locator("[data-progress-table]")).toHaveCount(0);
  await expect(page.getByText("还没有可以比较的训练记录")).toBeVisible();
  const bars = page.locator("[data-weekly-weeks]");
  await expect(bars).toContainText("共 0 次");
  await expect(bars).not.toContainText("最多一周");
});

test("进度页 390 宽：不横向溢出，五列都能读到（宽表在容器里滚）", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await seed(page, THREE_SESSIONS);
  await page.goto("/journal/progress");

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "390 宽不该出现横向滚动").toBeLessThanOrEqual(0);

  const row = page.locator("[data-progress-table] tbody tr").first();
  await expect(row).toContainText("杠铃卧推");
  await expect(row).toContainText("85 kg");

  // 六列都在（不再按屏幕宽度藏列），窄屏靠容器横向滚动，且容器可聚焦给键盘用户
  await expect(page.locator("[data-progress-table] thead th")).toHaveCount(6);
  const scroller = page.locator('[role="group"][aria-label*="训练进度表"]');
  await expect(scroller).toHaveAttribute("tabindex", "0");
  const canScroll = await scroller.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(canScroll, "窄屏下表格应当在容器里可横向滚动").toBe(true);
});
