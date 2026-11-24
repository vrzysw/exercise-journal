import { expect, test } from "@playwright/test";

/**
 * M0-3 验收之一：**禁用 localStorage**。
 *
 * 做法：在页面脚本跑起来之前，把 window.localStorage 的取值改成直接抛错
 * （Safari 无痕、企业策略禁用站点数据时，真实浏览器就是这个行为）。
 * 期望两件事：
 *   1. 页面顶部出现一句人话，而不是安静地假装一切正常；
 *   2. 点保存后停在原页、给出提示，用户填的内容还在（表单不丢）。
 */
test.describe("浏览器禁用本地存储时", () => {
  test("日志页给出提示；保存失败但不丢输入", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new Error("SecurityError: localStorage is disabled");
        },
      });
    });

    await page.goto("/journal");
    await expect(page.getByText("这个浏览器现在存不了数据")).toBeVisible();

    const session = `禁用存储 ${Date.now()}`;
    await page.goto("/journal/new");
    await expect(page.getByText("这个浏览器现在存不了数据")).toBeVisible();

    const sessionInput = page.getByPlaceholder("下肢 · 蹲");
    await expect(sessionInput).toBeVisible();
    await sessionInput.fill(session);

    await page.getByRole("button", { name: "保存这次训练" }).click();

    // 不许跳走：跳走就等于把"没存上"伪装成"存上了"
    await expect(page).toHaveURL(/\/journal\/new$/);
    const alert = page.getByRole("alert").filter({ hasText: "没能保存" });
    await expect(alert).toBeVisible();
    // 表单里填的东西还在
    await expect(sessionInput).toHaveValue(session);
  });
});
