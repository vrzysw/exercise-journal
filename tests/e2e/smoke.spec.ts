import { expect, test } from "@playwright/test";

/**
 * 三条冒烟 e2e（M0-2 验收要求：≥3 条）。
 *
 * 这里刻意**不**做视觉断言（像素、间距），那是 audit:layout 的活。
 * e2e 只回答一个问题：真实浏览器里，一条最短的用户路径能不能走通。
 */

test.describe("冒烟：骨架站能打开、能点、能存", () => {
  test("首页首屏渲染：标题 + 四个入口 + 免责声明", async ({ page }) => {
    await page.goto("/");

    // h1 是「先读懂身体，/ 再动。」中间有 <br>，用正则匹配合并后的可见文本
    await expect(page.getByRole("heading", { level: 1 })).toContainText("先读懂身体");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("再动");

    // 四大方向入口：至少各有一个链接指向对应路由（导航栏和卡片都算）
    for (const href of ["/muscles", "/equipment", "/nutrition", "/journal"]) {
      await expect(page.locator(`a[href="${href}"]`).first()).toBeVisible();
    }

    // 内容纪律：首页必须挂「非医疗建议」
    await expect(page.getByText("非医疗建议").first()).toBeVisible();
  });

  test("肌肉库 → 详情：卡片可点，详情页有内容", async ({ page }) => {
    await page.goto("/muscles");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const firstCard = page.locator('a[href^="/muscles/"]').first();
    await expect(firstCard).toBeVisible();
    const href = await firstCard.getAttribute("href");
    expect(href).toMatch(/^\/muscles\/[a-z0-9-]+$/);

    await firstCard.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    // 详情页把拉丁名/中文名之类的正文渲染出来，至少 h1 之外还有解剖区块标题
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("神经支配").first()).toBeVisible();
  });

  test("记一笔 → 保存 → 落到详情页，并且回到列表能看见", async ({ page }) => {
    const session = `e2e 冒烟 ${Date.now()}`;

    await page.goto("/journal/new");
    // 表单要等动作库加载完才渲染（否则只有一行「加载动作库…」）
    const sessionInput = page.getByPlaceholder("下肢 · 蹲");
    await expect(sessionInput).toBeVisible();
    await sessionInput.fill(session);

    // 默认已有一组（动作取动作库第一条、8 次、20 kg），不必再填
    await page.getByRole("button", { name: "保存这次训练" }).click();

    // 保存成功后 router.push 到 /journal/workout/<id>，id 形如 w-<base36><rand>
    await expect(page).toHaveURL(/\/journal\/workout\/w-[a-z0-9]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(session);

    // 回到列表：同一次浏览器上下文里 localStorage 还在，刚写的那条应该在最上面
    await page.goto("/journal/workout");
    await expect(page.getByText(session).first()).toBeVisible();
  });
});
