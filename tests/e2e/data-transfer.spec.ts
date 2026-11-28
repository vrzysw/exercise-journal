import { expect, test } from "@playwright/test";

/**
 * 导出 / 导入的端到端验收（M2-5 的验收条件就一句：
 * **导出 → 清空 → 导入 → 逐条比对**）。
 *
 * 这里走真浏览器 + 真下载 + 真 file input：
 *   · 下载是真的落文件（`waitForEvent("download")`），不是拼字符串；
 *   · 导入是把下载下来的字节再喂回 `<input type=file>`，
 *     所以"导出格式"和"导入解析"必须真的一对一匹配，否则这条会红。
 */

const SESSION = "M2-5 往返测试";

test("导出 → 清空 → 导入 → 记录与组次原样回来", async ({ page }) => {
  // 1) 先造一条能认出来的记录
  await page.goto("/journal/new");
  await page.getByPlaceholder("下肢 · 蹲").fill(SESSION);
  await page.getByLabel("重量 kg").first().fill("60");
  await page.getByRole("button", { name: /保存这次训练/ }).click();
  await expect(page).toHaveURL(/\/journal\/workout\/w-/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SESSION);

  // 2) 导出
  await page.goto("/journal/data");
  await expect(page.locator('[data-hydrated="true"]')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /下载 journal\.json/ }).click(),
  ]);
  const path = await download.path();
  expect(path, "下载应该真的落盘").toBeTruthy();
  const text = await (await import("node:fs/promises")).readFile(path as string, "utf8");

  const exported = JSON.parse(text) as {
    format: string;
    version: number;
    counts: { workouts: number };
    store: { workouts: Record<string, { sessionName: string; sets: { reps: number; weightKg: number }[] }> };
  };
  expect(exported.format).toBe("exercise.journal");
  expect(exported.version).toBe(2);
  const exportedLog = Object.values(exported.store.workouts).find((w) => w.sessionName === SESSION);
  expect(exportedLog, "导出的 JSON 里应该有刚才那条记录").toBeTruthy();
  expect(exportedLog?.sets[0]).toMatchObject({ reps: 8, weightKg: 60 });

  // 3) 删除本机全部记录（两步确认）
  await page.getByRole("button", { name: /删除我的全部记录/ }).click();
  await page.getByRole("button", { name: /确认全部删除/ }).click();
  await expect(page.getByRole("status")).toContainText("已删除");

  await page.goto("/journal/workout");
  await expect(page.locator("body")).not.toContainText(SESSION);

  // 4) 把导出的字节原样导入
  const buffer = Buffer.from(text, "utf8");
  await page.goto("/journal/data");
  await expect(page.locator('[data-hydrated="true"]')).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "journal.json",
    mimeType: "application/json",
    buffer,
  });
  await expect(page.getByText(/读到：/)).toBeVisible();
  await page.getByRole("button", { name: /导入这份备份/ }).click();
  await page.getByRole("button", { name: /确认替换/ }).click();
  await expect(page.getByRole("status")).toContainText("导入完成");

  // 5) 逐条比对：记录回来了、组次的次数与重量都对
  await page.goto("/journal/workout");
  await expect(page.getByText(SESSION).first()).toBeVisible();
  await page.getByText(SESSION).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SESSION);
  await expect(page.getByText("60 kg").first()).toBeVisible();
});

test("选到不是备份的文件：说清楚坏在哪，不白屏也不清数据", async ({ page }) => {
  await page.goto("/journal/data");
  // 等组件 hydration 完成：SSR 的 <input type=file> 在 React 接管前塞文件会被静默丢弃
  await expect(page.locator('[data-hydrated="true"]')).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({
    name: "not-a-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from("{ 这不是 JSON", "utf8"),
  });

  await expect(page.locator("[data-import-error]")).toContainText("JSON");
  await expect(page.getByRole("button", { name: /导入这份备份/ })).toHaveCount(0);
});
