import { expect, test } from "@playwright/test";

/**
 * 键盘可用性（M4-3）。
 *
 * 只验三件「真断了就完全没法用」的事：
 * ① 第一个 Tab 是「跳到主内容」，回车能真的把焦点送进 <main>；
 * ② 用键盘（不用鼠标）能填完一次训练并提交；
 * ③ 提交按钮在焦点里可见（不会被 sticky 页头遮住）——这里用「能按到并生效」间接证明。
 */

test("第一个 Tab 是「跳到主内容」，Enter 后焦点落在 main", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });

  await page.keyboard.press("Tab");
  const focusedText = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  expect(focusedText).toBe("跳到主内容");

  await page.keyboard.press("Enter");
  const active = await page.evaluate(() => ({
    id: (document.activeElement as HTMLElement | null)?.id ?? "",
    hash: location.hash,
  }));
  expect(active.id).toBe("main");
  expect(active.hash).toBe("#main");
});

test("只用键盘能记一笔训练并保存成功", async ({ page }) => {
  await page.goto("/journal/new", { waitUntil: "networkidle" });

  // 用 Tab 一路走到「训练主题」输入框：不假设中间有几个可聚焦元素，找一个上限
  const sessionInput = page.getByPlaceholder("下肢 · 蹲");
  let reached = false;
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press("Tab");
    const isIt = await sessionInput.evaluate((el) => el === document.activeElement);
    if (isIt) {
      reached = true;
      break;
    }
  }
  expect(reached, "40 次 Tab 之内应该能走到训练主题输入框").toBeTruthy();

  await page.keyboard.type("M4-3 键盘测试");

  // Tab 到「重量 kg」填一个数（每组都有，第一个即可）
  const weightInput = page.getByLabel("重量 kg").first();
  reached = false;
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press("Tab");
    const isIt = await weightInput.evaluate((el) => el === document.activeElement);
    if (isIt) {
      reached = true;
      break;
    }
  }
  expect(reached, "20 次 Tab 之内应该能走到重量输入框").toBeTruthy();
  await page.keyboard.type("60");

  // Tab 到保存按钮并回车
  const save = page.getByRole("button", { name: /保存这次训练/ });
  reached = false;
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press("Tab");
    const isIt = await save.evaluate((el) => el === document.activeElement);
    if (isIt) {
      reached = true;
      break;
    }
  }
  expect(reached, "40 次 Tab 之内应该能走到保存按钮").toBeTruthy();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("M4-3 键盘测试");
});
