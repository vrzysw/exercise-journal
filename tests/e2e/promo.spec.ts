import { expect, test } from "@playwright/test";

/**
 * 门面页 e2e（M15-5）：宣传介绍页 /promo、关于页 /about、首页首屏 CTA 与免注册入口。
 *
 * 只验证「真实浏览器里走得通」：标题/入口在、标签能切、滑杆能改数、截图能加载、
 * 从首页点「免注册记第一笔」能直接到录入表单（中途不弹登录墙）。
 */

test.describe("宣传介绍页 /promo（M12-7 / M12-8）", () => {
  test("首屏：标题、三个入口与真实数字", async ({ page }) => {
    await page.goto("/promo", { waitUntil: "networkidle" });

    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toContainText("先读懂身体");
    await expect(h1).toContainText("再动");

    await expect(page.locator('a[href="/journal/new"]').first()).toBeVisible();
    await expect(page.locator('a[href="/muscles/atlas"]').first()).toBeVisible();
    await expect(page.locator('a[href="/about"]').first()).toBeVisible();

    // 首屏统计栏来自 repository 现算，不是写死的宣传口径
    await expect(page.getByText("块肌肉 · 3D 图谱").first()).toBeVisible();
    await expect(page.getByText("登录门槛").first()).toBeVisible();
  });

  test("先查后练：三标签切换，鼠标与键盘都可用", async ({ page }) => {
    await page.goto("/promo", { waitUntil: "networkidle" });

    const tabs = page.locator("[data-promo-tabs] [role=tab]");
    await expect(tabs).toHaveCount(3);
    await expect(page.locator('[data-promo-panel="muscle"]')).toBeVisible();

    // 鼠标切到「查器械」：面板换成真实条目高位下拉器
    await tabs.nth(1).click();
    const equipmentPanel = page.locator('[data-promo-panel="equipment"]');
    await expect(equipmentPanel).toBeVisible();
    await expect(equipmentPanel).toContainText("高位下拉器");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('[data-promo-panel="muscle"]')).toBeHidden();

    // 键盘：方向键右键切到「查动作」（WAI-ARIA tabs）
    await tabs.nth(1).focus();
    await tabs.nth(1).press("ArrowRight");
    const exercisePanel = page.locator('[data-promo-panel="exercise"]');
    await expect(exercisePanel).toBeVisible();
    await expect(exercisePanel).toContainText("杠铃深蹲");
    await expect(exercisePanel.locator('a[href="/exercises/back-squat"]')).toBeVisible();
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");

    // 面板里的链接都是真的站内地址
    await expect(equipmentPanel.locator('a[href="/equipment/lat-pulldown"]')).toHaveCount(1);
  });

  test("浅色主题下宣传页跟着变浅：暖纸底深字，舞台与全站同 token", async ({ page }) => {
    // 2026-12-17：/promo 不再固定深色，切到 light 时舞台跟着换成暖纸底。
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/promo", { waitUntil: "networkidle" });

    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const htmlBg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(htmlBg).toBe("rgb(247, 244, 238)");
    const stageBg = await page
      .locator("[data-promo-page]")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(stageBg).toBe("rgb(247, 244, 238)");
    const h1Color = await page
      .getByRole("heading", { level: 1 })
      .evaluate((el) => getComputedStyle(el).color);
    expect(h1Color).toBe("rgb(23, 19, 15)");

    // 切回深色：同一张舞台回到暖黑（8 7 6）
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/promo", { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const darkBg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(darkBg).toBe("rgb(8, 7, 6)");
  });

  test("算容量：拖滑杆实时重算，CTA 指向真实录入页", async ({ page }) => {
    await page.goto("/promo", { waitUntil: "networkidle" });

    const demo = page.locator("[data-promo-volume-demo]");
    await demo.scrollIntoViewIfNeeded();
    const out = demo.locator("[data-promo-volume]");
    // 默认 60 kg × 8 次 × 3 组 = 1,440 kg
    await expect(out).toContainText("1,440");

    await demo.locator('[data-promo-range="weight"]').fill("80");
    await expect(out).toContainText("1,920");

    await demo.locator('[data-promo-range="sets"]').fill("5");
    await expect(out).toContainText("3,200");

    await demo.locator('[data-promo-range="reps"]').fill("10");
    await expect(out).toContainText("4,000");
    await expect(demo.locator('a[href="/journal/new"]')).toBeVisible();
  });

  test("滚动叙事：往下滚能露出全部章节（试验 ① 不遮内容）", async ({ page }) => {
    await page.goto("/promo", { waitUntil: "networkidle" });

    for (const text of ["新手卡住的地方", "三步，不用注册", "不是空壳。"]) {
      await page.getByText(text).first().scrollIntoViewIfNeeded();
      await expect(page.getByText(text).first()).toBeVisible();
      await expect(page.getByText(text).first()).toHaveCSS("opacity", "1");
    }
  });
});

test.describe("关于页 /about（M12-1）", () => {
  test("标题、三张真实截图都能加载，且链回 /promo 与录入页", async ({ page }) => {
    await page.goto("/about", { waitUntil: "networkidle" });

    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toContainText("先查后练");

    const imgs = page.locator('img[src^="/about/"]');
    await expect(imgs).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await imgs.nth(i).scrollIntoViewIfNeeded();
      await expect
        .poll(async () => imgs.nth(i).evaluate((el) => (el as HTMLImageElement).naturalWidth), {
          message: `第 ${i + 1} 张截图没加载出来`,
        })
        .toBe(1440);
    }

    await expect(page.locator('a[href="/promo"]').first()).toBeVisible();
    await expect(page.locator('a[href="/journal/new"]').first()).toBeVisible();
    await expect(page.getByText("非医疗建议").first()).toBeVisible();
  });
});

test.describe("首页首屏与免注册试用路径（M12-2 / M12-3）", () => {
  test("首屏不滚动就能看到主 CTA，点「免注册记第一笔」直接到录入表单", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });

    const cta = page.locator('main a[href="/journal/new"]').first();
    await expect(cta).toBeVisible();
    await expect(cta).toContainText("免注册记第一笔");

    // 次 CTA 与「这个网站是什么？」也在首屏可见
    await expect(page.locator('main a[href="/muscles/atlas"]').first()).toBeVisible();
    await expect(page.locator('main a[href="/about"]').first()).toBeVisible();

    await cta.click();
    await expect(page).toHaveURL(/\/journal\/new$/);
    // 录入表单直接出现，不经过登录页
    await expect(page.getByPlaceholder("下肢 · 蹲")).toBeVisible();
    await expect(page).not.toHaveURL(/\/login/);
  });

  test("试一试区块：设备存储与示例记录说明可见，三步链接都在", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });

    const trySection = page.locator("section[aria-labelledby='try-heading']");
    await trySection.scrollIntoViewIfNeeded();
    await expect(trySection.getByRole("heading", { name: "不用注册，先记一笔。" })).toBeVisible();
    await expect(trySection.getByText(/先存在这台设备上/)).toBeVisible();
    await expect(trySection.getByText(/示例记录/)).toBeVisible();
    await expect(trySection.locator('a[href="/journal/progress"]').first()).toBeVisible();
  });

  test("页脚可以从任意页到「关于」与「宣传介绍」", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const footer = page.locator("footer");
    await footer.locator('a[href="/about"]').click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("先查后练");

    await page.locator("footer").locator('a[href="/promo"]').click();
    await expect(page).toHaveURL(/\/promo$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("先读懂身体");
  });
});
