import { expect, test, type Page } from "@playwright/test";

/**
 * M9-4 本周回顾 + M9-5 纪录墙（2026-12-08）。
 *
 * 只钉住两件容易写错的事：
 * ① 「本周」按周一起算，上周的记录不能混进本周的次数；
 * ② 纪录墙只列带重量的动作，且重量取单组最大（不是总容量）。
 */

const KEY = "exercise.journal.v2";

function iso(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function mondayOfThisWeek(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function workout(id: string, date: string, sets: { exerciseId: string; reps: number; weightKg: number }[]) {
  const at = new Date(`${date}T09:00:00.000Z`).toISOString();
  return { id, date, sessionName: `M9 ${id}`, sets, durationMin: 50, note: null, createdAt: at, updatedAt: at, revision: 1 };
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

test("本周回顾按周一起算，纪录墙按单组最大重量", async ({ page }) => {
  const monday = mondayOfThisWeek();
  const thisWeek = iso(monday);
  const prevWednesday = new Date(monday);
  prevWednesday.setDate(monday.getDate() - 5);

  await seed(page, [
    workout("w-this", thisWeek, [
      { exerciseId: "x-bench-press", reps: 5, weightKg: 100 },
      { exerciseId: "x-bench-press", reps: 8, weightKg: 80 },
    ]),
    workout("w-last", iso(prevWednesday), [{ exerciseId: "x-squat", reps: 10, weightKg: 60 }]),
  ]);

  await page.goto("/journal/progress");
  const review = page.locator("[data-weekly-review]");
  await expect(review).toContainText("本周回顾");
  await expect(review).toContainText("训练次数");
  await expect(review.locator("[data-weekly-note]")).toContainText("上周同期 1 次");

  const wall = page.locator("[data-record-wall]");
  const bench = wall.locator('[data-record-row="x-bench-press"]');
  await expect(bench).toContainText("100 kg");
  // 深蹲上周练过，但纪录墙是「当前最大」——历史纪录仍该出现
  await expect(wall.locator('[data-record-row="x-squat"]')).toContainText("60 kg");
});
