import { expect, test } from "@playwright/test";

/**
 * docs/17 #32：进度页的「相对力量」区块。
 *
 * 这一页的读数全靠「今天往前推」构造，不写死任何日期——
 * 趋势窗口是滑动的，写死日期会在几周后自然变红（body.spec 已经栽过一次）。
 */

const JOURNAL_KEY = "exercise.journal.v2";
const SEEDED_KEY = "exercise.journal.seeded";

const daysAgo = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const workout = (id: string, date: string, exerciseId: string, weightKg: number) => ({
  id,
  date,
  sessionName: "相对力量测试",
  sets: [{ exerciseId, reps: 5, weightKg, rpe: null }],
  durationMin: 45,
  note: null,
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
  revision: 1,
});

const metric = (id: string, date: string, weightKg: number) => ({
  id,
  date,
  weightKg,
  waistCm: null,
  bodyFatPct: null,
  note: null,
  createdAt: `${date}T08:00:00.000Z`,
  updatedAt: `${date}T08:00:00.000Z`,
  revision: 1,
});

function store(bodyMetrics: unknown[], workouts: unknown[]) {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    workouts: Object.fromEntries((workouts as { id: string }[]).map((w) => [w.id, w])),
    bodyMetrics: Object.fromEntries((bodyMetrics as { id: string }[]).map((m) => [m.id, m])),
    dietEntries: {},
    routines: {},
  };
}

async function seed(page: import("@playwright/test").Page, bodyMetrics: unknown[], workouts: unknown[]) {
  await page.addInitScript(
    ([key, seededKey, payload]) => {
      window.localStorage.setItem(key, payload);
      window.localStorage.setItem(seededKey, "1");
    },
    [JOURNAL_KEY, SEEDED_KEY, JSON.stringify(store(bodyMetrics, workouts))] as const,
  );
}

test("相对力量：用那天的体重算倍数，过期的不算并说明原因", async ({ page }) => {
  await seed(
    page,
    // 2 天前 80 kg（对「1 天前那次」有效）、60 天前 90 kg（对「10 天前那次」已过期）
    [metric("m-near", daysAgo(2), 80), metric("m-old", daysAgo(60), 90)],
    [
      workout("w-bench", daysAgo(1), "bench-press", 100),
      workout("w-squat", daysAgo(10), "squat", 90),
      workout("w-pullup", daysAgo(1), "pull-up", 0),
    ],
  );

  await page.goto("/journal/progress");

  const table = page.locator("[data-relative-table]");
  await expect(table).toBeVisible();

  // 能比的排前面：卧推 100 / 80 = 1.25
  const bench = page.locator('[data-relative-row="bench-press"]');
  await expect(bench).toContainText("100 kg");
  await expect(bench).toContainText("80 kg");
  await expect(bench.locator("[data-relative-ratio]")).toHaveText("1.25×");

  // 深蹲那次在 10 天前，能用的最近的体重是 60 天前的 90 kg → 隔了 50 天，过期不算倍数
  const squat = page.locator('[data-relative-row="squat"]');
  await expect(squat.locator("[data-relative-ratio]")).toHaveText("—");
  await expect(squat).toContainText("隔了");

  // 自重动作没有相对力量（分子是 0）
  const pull = page.locator('[data-relative-row="pull-up"]');
  await expect(pull.locator("[data-relative-ratio]")).toHaveText("—");
  await expect(pull).toContainText("自重动作");
});

test("相对力量：一条体重都没有时，只列重量并指路去记体重", async ({ page }) => {
  await seed(page, [], [workout("w-bench", daysAgo(3), "bench-press", 80)]);

  await page.goto("/journal/progress");

  const bench = page.locator('[data-relative-row="bench-press"]');
  await expect(bench).toContainText("80 kg");
  await expect(bench.locator("[data-relative-ratio]")).toHaveText("—");
  await expect(bench).toContainText("没有体重记录");
  await expect(page.getByText(/去「身体指标」记一次体重就有了/)).toBeVisible();
});
