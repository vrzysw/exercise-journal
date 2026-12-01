import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * 浅色主题（docs/17 #20，M4-17）。
 *
 * 这一组测试盯三件容易做歪的事：
 *   1. **首帧就对**：主题必须在 `<head>` 的内联脚本里定好，否则会闪一帧深色（肉眼可见的脏）；
 *   2. **选择记得住**：点过之后写进 localStorage，刷新不回到深色；没点过则跟随系统；
 *   3. **浅色下也得过无障碍**：只换 token 不换组件，但对比度全变了——必须逐页扫。
 */

const THEME_KEY = "exercise.theme";
const PAGES = ["/", "/journal/workout", "/muscles"];

test("默认跟随系统；点一下切浅色并记住", async ({ page }) => {
  // 先明确「没存过、系统是深色」
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "切到浅色主题" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // 存进 localStorage，刷新后仍是浅色
  expect(await page.evaluate((key) => window.localStorage.getItem(key), THEME_KEY)).toBe("light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // 存过之后系统改回深色，也不该被它覆盖
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("没存过时跟随系统的浅色", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("浅色主题下三页没有 critical/serious/moderate 无障碍障碍", async ({ page }) => {
  await page.addInitScript((key) => window.localStorage.setItem(key, "light"), THEME_KEY);

  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const blocking = results.violations.filter((v) =>
      ["critical", "serious", "moderate"].includes(v.impact ?? ""),
    );
    expect(
      blocking.map((v) => `${path} → ${v.id} (${v.impact}): ${v.nodes[0]?.target?.join(" ") ?? ""}`),
      `浅色主题下 ${path} 有阻断级无障碍问题`,
    ).toEqual([]);
  }
});
