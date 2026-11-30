import { expect, test } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 导入的「合并」模式（docs/17 #14）。
 *
 * 之前的导入只有一种语义：先清后写 = **替换**。换台设备把备份带回来没问题，
 * 但「两台设备各有一批记录、想合到一起」就只能先搬完再手工补——这条守的是新加的那一半：
 * 合并**不删本机独有的记录**，同 id 用文件里那份，并且把两个计数说给用户听。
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
    "w-keep": workout("w-keep", "本机独有的那条", day(3)),
    "w-both": workout("w-both", "本机旧版本", day(2)),
  },
  dietEntries: {},
  bodyMetrics: {},
  routines: {},
};

const FILE_STORE = {
  version: 2,
  workouts: {
    "w-both": workout("w-both", "文件里的新版本", day(2)),
    "w-file": workout("w-file", "只在文件里", day(1)),
  },
  dietEntries: {},
  bodyMetrics: {},
  routines: {},
};

async function pickBackup(page: import("@playwright/test").Page) {
  const dir = join(process.cwd(), "test-results", "import-merge");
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

  // 等 React 挂载（M2-5 的老坑：SSR 的 file input 在挂载前也能点，事件会被丢掉）
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.locator('input[type="file"]').setInputFiles(file);
}

test("合并模式：本机独有的记录还在，同号的换成文件里那份", async ({ page }) => {
  await page.addInitScript(
    ([key, flag, store]) => {
      window.localStorage.setItem(key, store);
      window.localStorage.setItem(flag, "1");
    },
    [JOURNAL_KEY, SEED_FLAG_KEY, JSON.stringify(SEED_STORE)] as const,
  );

  await page.goto("/journal/data");
  await pickBackup(page);

  // 默认仍然是「替换」：危险的那一种必须先被看见
  const mode = page.locator("[data-import-mode]");
  await expect(mode).toHaveAttribute("data-import-mode", "replace");

  // 选「合并」后，警告文案换成合并的语义（说清它不认删除）
  await page.locator("[data-import-mode-merge]").check();
  await expect(mode).toHaveAttribute("data-import-mode", "merge");
  const mergeNote = page.locator("[data-import-merge-note]");
  await expect(mergeNote).toBeVisible();
  await expect(mergeNote).toContainText("不会删掉");
  await expect(mergeNote).toContainText("不认");

  // 逐条对比必须换口径：合并一条都不会掉，不能拿「会没掉」吓人
  await expect(page.locator("[data-import-diff-merge]")).toContainText("本机独有的 1 条一条不动");
  await expect(page.locator("[data-import-diff]")).toHaveCount(0);
  await expect(page.locator("[data-import-lost]")).toHaveCount(0);

  // 合并只加不删，所以只点一次（替换要两步确认）
  await page.getByRole("button", { name: "合并这份备份" }).click();

  await expect(page.getByText(/合并完成：/)).toBeVisible();
  await expect(page.getByText(/加进来 1 条，替换了同号的 1 条/)).toBeVisible();

  // 关键断言：本机独有的那条必须还在（这正是合并与替换的区别）
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), JOURNAL_KEY);
  const store = JSON.parse(stored ?? "{}") as { workouts: Record<string, { sessionName: string }> };
  expect(Object.keys(store.workouts).sort()).toEqual(["w-both", "w-file", "w-keep"]);
  expect(store.workouts["w-keep"].sessionName).toBe("本机独有的那条");
  expect(store.workouts["w-both"].sessionName).toBe("文件里的新版本");
});
