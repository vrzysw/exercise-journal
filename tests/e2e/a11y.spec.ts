import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * 无障碍守门（M4-3）。
 *
 * 只拦 critical 与 serious：这两级是「真的用不了」（对比度不足、控件没名字、
 * 表单没有 label、页面没有 h1 之类）。moderate/minor 会有很多「建议」，全拦
 * 会变成噪声，反而让人开始整段 disable。
 *
 * 打印 violation 的 id 与命中节点数，是为了失败时能直接照着修，而不是只看到一个数字。
 */

const PAGES = [
  { path: "/", name: "首页" },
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

for (const page of PAGES) {
  test(`${page.name}（${page.path}）没有 critical / serious 障碍`, async ({ page: pw }) => {
    await pw.goto(page.path, { waitUntil: "networkidle" });
    // 首页的状态行与数据页的迁移卡片都是客户端渲染，等它们落定再扫
    await pw.waitForTimeout(300);

    const results = await new AxeBuilder({ page: pw })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const blocking = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );

    const summary = blocking
      .map((v) => `${v.impact}: ${v.id} × ${v.nodes.length} → ${v.help}`)
      .join("\n");

    expect(blocking, summary || "没有 critical / serious 问题").toHaveLength(0);
  });
}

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
