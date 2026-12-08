import { expect, test } from "@playwright/test";

/**
 * M9-2 / M9-3：两个「省事」入口。
 *
 * 都在 localStorage 上种数据，不走 UI 录入（那是 diet.spec / journal-edit 的职责）：
 *   1. 训练详情「按这次再练一次」→ /journal/new?from= 预填组次/重量/RPE，日期归今天；
 *   2. 饮食页「照昨天记」→ 复制昨天同餐次/同食物/同克数，按 slot|foodId|grams 去重。
 */

const STORE_KEY = "exercise.journal.v2";

function isoDay(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}

async function seed(page: import("@playwright/test").Page, store: unknown) {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    [STORE_KEY, JSON.stringify(store)] as const,
  );
}

test("训练详情「按这次再练一次」：组次带过来、日期是今天", async ({ page }) => {
  const past = isoDay(-3);
  await seed(page, {
    version: 2,
    workouts: {
      "w-copy": {
        id: "w-copy",
        date: past,
        sessionName: "上肢推",
        sets: [
          { exerciseId: "x-bench-press", reps: 8, weightKg: 40, rpe: 8 },
          { exerciseId: "x-bench-press", reps: 8, weightKg: 40 },
        ],
        durationMin: 55,
        note: "肩有点紧",
        createdAt: `${past}T10:00:00.000Z`,
        updatedAt: `${past}T10:00:00.000Z`,
        revision: 1,
      },
    },
    dietEntries: {},
    bodyMetrics: {},
    routines: {},
  });

  await page.goto("/journal/workout/w-copy");
  await page.locator("[data-copy-workout]").click();

  await expect(page).toHaveURL(/\/journal\/new\?from=w-copy/);
  await expect(page.locator("[data-copy-note]")).toContainText(past);
  await expect(page.locator("[data-copy-note]")).toContainText("2 组");
  await expect(page.locator('input[type="date"]')).toHaveValue(isoDay(0));
  await expect(page.locator("[data-set-row]")).toHaveCount(2);
});

test("饮食页「照昨天记」：复制一条、跳过今天已有的那条", async ({ page }) => {
  const today = isoDay(0);
  const yesterday = isoDay(-1);
  await seed(page, {
    version: 2,
    workouts: {},
    bodyMetrics: {},
    routines: {},
    dietEntries: {
      "d-y1": {
        id: "d-y1",
        date: yesterday,
        slot: "breakfast",
        foodId: "f-chicken-breast",
        grams: 150,
        createdAt: `${yesterday}T08:00:00.000Z`,
      },
      "d-y2": {
        id: "d-y2",
        date: yesterday,
        slot: "lunch",
        foodId: "f-whole-egg",
        grams: 100,
        createdAt: `${yesterday}T12:00:00.000Z`,
      },
      "d-t1": {
        id: "d-t1",
        date: today,
        slot: "breakfast",
        foodId: "f-chicken-breast",
        grams: 150,
        createdAt: `${today}T08:00:00.000Z`,
      },
    },
  });

  await page.goto("/journal/diet");
  await page.locator("[data-copy-yesterday]").click();

  await expect(page.getByRole("status")).toContainText("已照昨天记下 1 条");
  await expect(page.getByRole("status")).toContainText("跳过 1 条");
  // 昨天 2 条 + 今天 2 条（原有 1 + 复制 1）
  await expect(page.locator("[data-diet-row]")).toHaveCount(4);
  const todayKcal = await page.locator(`[data-day-total="${today}"]`).getAttribute("data-total-kcal");
  expect(Number(todayKcal)).toBeGreaterThan(159);
});
