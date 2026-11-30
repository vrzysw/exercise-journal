import { expect, test } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 导入前逐条对 id（M3-5 后续）。
 *
 * 「导入」和「迁移」是同一个动作的两个入口：都是先清后写，
 * 所以都要在动手前说清「会覆盖多少、会丢多少」。迁移卡片需要真会话（进不去），
 * 导入这一步可以在浏览器里真跑，就把它守在这里。
 *
 * 种子：本机 w-keep + w-gone，文件里 w-keep + w-new ⇒ 重复 1、新增 1、丢 1。
 */

const JOURNAL_KEY = "exercise.journal.v2";
const SEED_FLAG_KEY = "exercise.journal.seeded";

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function workout(id: string, sessionName: string, date: string) {
  return {
    id,
    date,
    sessionName,
    durationMin: 45,
    note: null,
    sets: [{ id: `${id}-s1`, exerciseId: "x-bench-press", reps: 8, weightKg: 60, rpe: null }],
    createdAt: `${date}T09:00:00.000Z`,
    updatedAt: `${date}T09:00:00.000Z`,
    revision: 1,
  };
}

const SEED_STORE = {
  version: 2,
  workouts: {
    "w-keep": workout("w-keep", "留着的那条", day(3)),
    "w-gone": workout("w-gone", "会没掉的那条", day(2)),
  },
  dietEntries: {},
  bodyMetrics: {},
  routines: {},
};

const FILE_STORE = {
  version: 2,
  workouts: {
    "w-keep": workout("w-keep", "文件里的那条", day(3)),
    "w-new": workout("w-new", "只在文件里", day(1)),
  },
  dietEntries: {},
  bodyMetrics: {},
  routines: {},
};

test("导入前逐条对 id：说清会覆盖几条、丢几条", async ({ page }) => {
  await page.addInitScript(
    ([key, flag, store]) => {
      window.localStorage.setItem(key, store);
      // 标记「种子已播过」，否则 demo- 示例会被塞进来，条数就没法断定了
      window.localStorage.setItem(flag, "1");
    },
    [JOURNAL_KEY, SEED_FLAG_KEY, JSON.stringify(SEED_STORE)] as const,
  );

  await page.goto("/journal/data");

  const dir = join(process.cwd(), "test-results", "import-diff");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const file = join(dir, "journal.json");
  writeFileSync(
    file,
    JSON.stringify(
      {
        format: "exercise.journal",
        version: 2,
        exportedAt: new Date().toISOString(),
        counts: { workouts: 2, dietEntries: 0, bodyMetrics: 0, routines: 0 },
        store: FILE_STORE,
      },
      null,
      2,
    ),
    "utf8",
  );

  // 等 React 挂载：file input 在 SSR 里就能点，挂载前 setInputFiles 的事件会被丢掉（M2-5 的老坑）
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.locator('input[type="file"]').setInputFiles(file);

  // 1 条会没掉（w-gone）：这个数字写在 data 属性上，点确认之前就能看见
  const diff = page.locator("[data-import-diff]");
  await expect(diff).toBeVisible();
  await expect(diff).toHaveAttribute("data-import-diff", "1");
  await expect(diff).toContainText("现在有 2 条、文件里有 2 条");
  await expect(diff).toContainText("两边重复 1 条");
  await expect(diff).toContainText("只在新的那份里有 1 条");
  await expect(diff).toContainText("原来那 1 条会没掉");

  // 「会没掉的是哪几条」——光说 1 条没法让人判断该不该继续
  const lost = page.locator("details[data-import-lost]");
  await expect(lost).toBeVisible();
  await expect(lost).not.toHaveAttribute("open", "");
  await lost.locator("summary").click();
  await expect(lost).toContainText("训练");

  // 换台设备/换浏览器之前，先把现在这份导出去，是唯一后悔药
  await expect(page.locator("[data-import-export-first]")).toBeVisible();
});
