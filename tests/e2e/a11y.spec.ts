import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * 无障碍守门（M4-3，2026-12-01 按 docs/17 #26 收紧到 moderate）。
 *
 * 级别口径（axe 的 impact）：
 *  - critical / serious = 「真的用不了」（对比度不足、控件没名字、没有 h1）——一直拦；
 *  - **moderate = 「能用但不顺」**（重复 landmark、heading 层级跳级、链接文字只有"→"），
 *    这一类不难修，但一直放着就会变成"以后再说"。所以现在也拦，只是文案里写清它的性质；
 *  - minor 不拦：那条多半是建议（例如建议把 lang 换成更具体的子标签），拦了只会让人整段 disable。
 *
 * 打印 violation 的 id 与命中节点数，是为了失败时能直接照着修，而不是只看到一个数字。
 */

const PAGES = [
  { path: "/", name: "首页" },
  { path: "/about", name: "关于这个网站" },
  { path: "/promo", name: "宣传介绍" },
  { path: "/muscles", name: "肌肉库" },
  { path: "/exercises", name: "动作库" },
  { path: "/nutrition", name: "用餐" },
  { path: "/journal", name: "日志概览" },
  { path: "/journal/data", name: "数据与备份" },
  { path: "/journal/progress", name: "训练进度" },
  { path: "/privacy", name: "隐私说明" },
  // /offline 是断网时唯一能到的页：它自己要是读不了，兜底就白做了
  { path: "/offline", name: "离线兜底页" },
];

/** 拦下来的级别：critical / serious / moderate */
const BLOCKING_IMPACTS = new Set(["critical", "serious", "moderate"]);

/** 扫一页并断言：深色/浅色共用同一套口径（M4-3 收紧后的 BLOCKING_IMPACTS）。 */
async function expectNoBlocking(pw: Page, path: string, theme: "dark" | "light") {
  await pw.goto(path, { waitUntil: "networkidle" });
  // 首页的状态行与数据页的迁移卡片都是客户端渲染，等它们落定再扫
  await pw.waitForTimeout(300);

  // 浅色扫描要确认真的是在浅色下扫的：主题由 <head> 内联脚本在首帧定好
  await expect(pw.locator("html")).toHaveAttribute("data-theme", theme);

  // /promo 的滚动淡入（试验 ①）在进入视口前是 opacity:0；先分段滚到底把内容全部露出，
  // 否则 axe 扫的是「还没显示出来的页面」，等于没扫。
  if (path === "/promo") {
    const height = await pw.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 500) {
      await pw.evaluate((top) => window.scrollTo(0, top), y);
      await pw.waitForTimeout(120);
    }
    await pw.evaluate(() => window.scrollTo(0, 0));
    await pw.waitForTimeout(200);
  }

  const results = await new AxeBuilder({ page: pw })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const blocking = results.violations.filter((v) => v.impact != null && BLOCKING_IMPACTS.has(v.impact));

  const summary = blocking
    .map(
      (v) =>
        `${v.impact}: ${v.id} × ${v.nodes.length} → ${v.help}\n  ` +
        v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(" "))
          .join("\n  "),
    )
    .join("\n");

  expect(blocking, summary || "没有 critical / serious / moderate 问题").toHaveLength(0);
}

for (const page of PAGES) {
  test(`${page.name}（${page.path}）没有 critical / serious / moderate 障碍`, async ({ page: pw }) => {
    await expectNoBlocking(pw, page.path, "dark");
  });
}

/**
 * 浅色主题全站扫描（2026-12-16 补，对应 M15-5）。
 * 之前 playwright.config 全局 colorScheme:"dark"，浅色只在 theme.spec.ts 扫了 3 页（/、/journal/workout、/muscles），
 * 结果 /promo 整页发白这种问题漏到了重拍才暴露。现在浅色与深色走同一份 PAGES 清单、同一套阻断级别。
 */
test.describe("浅色主题全站无障碍", () => {
  test.use({ colorScheme: "light" });

  for (const page of PAGES) {
    test(`浅色 · ${page.name}（${page.path}）没有 critical / serious / moderate 障碍`, async ({
      page: pw,
    }) => {
      await expectNoBlocking(pw, page.path, "light");
    });
  }
});

/**
 * 触控目标：只在「粗指针」（手指）下要求 44×44。
 * 桌面鼠标不适用——把 chip 撑到 44 高只是让界面变胖。
 * Playwright 默认是细指针，所以这里单独开一个 hasTouch 的上下文。
 */
test.describe("触控目标（手指设备）", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const path of ["/muscles", "/exercises", "/journal"]) {
    test(`${path} 的可点元素都 ≥44×44`, async ({ page }) => {
      await page.goto(path, { waitUntil: "networkidle" });

      const small = await page.evaluate(() => {
        const out: { text: string; w: number; h: number }[] = [];
        for (const el of document.querySelectorAll(".tap")) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.height < 44 || r.width < 44) {
            out.push({
              text: (el.textContent ?? "").trim().slice(0, 12),
              w: Math.round(r.width),
              h: Math.round(r.height),
            });
          }
        }
        return out;
      });

      expect(small, JSON.stringify(small, null, 2)).toHaveLength(0);
    });
  }
});
