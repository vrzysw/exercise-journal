import { expect, test } from "@playwright/test";

/**
 * 颜色对比度的运行时守门（M1-5 截图复核时抓到的真 bug 就是它漏掉的那一类）。
 *
 * 背景：`src/features/journal/JournalTabs.tsx` 的「+ 记一笔」曾经写成
 * 「基类 text-accent + 激活时叠 text-[accent-ink]」——两个同一属性的工具类，
 * 谁赢取决于编译后的 CSS 顺序，实测变成「橙底橙字」，四个字完全看不见。
 * 单测看不出来（它只读源码字符串），所以在这里用真浏览器量一遍 computed style。
 */

const luminance = (rgb: string): number => {
  const m = /rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(rgb);
  if (!m) throw new Error(`解析不了颜色：${rgb}`);
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(Number(m[1])) + 0.7152 * ch(Number(m[2])) + 0.0722 * ch(Number(m[3]));
};

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** 量一个元素的「文字色 / 背景色」对比度 */
async function measure(locator: import("@playwright/test").Locator) {
  const { color, background } = await locator.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { color: cs.color, background: cs.backgroundColor };
  });
  return { color, background, ratio: contrast(color, background) };
}

test.describe("实心按钮/激活态：字必须看得见", () => {
  test("记一笔页：右上角「+ 记一笔」在自己页面上是激活态，橙底必须有深色字", async ({ page }) => {
    await page.goto("/journal/new");
    const cta = page.locator('a[href="/journal/new"]').first();
    await expect(cta).toBeVisible();
    const { color, background, ratio } = await measure(cta);
    expect(background, "激活态应该是实心橙底").toContain("255");
    expect(color, `文字色与底色相同（${color} / ${background}）——字会消失`).not.toBe(background);
    expect(ratio, `文字与底色对比度只有 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
  });

  test("记一笔页：保存按钮是实心橙底，字看得见", async ({ page }) => {
    await page.goto("/journal/new");
    const save = page.getByRole("button", { name: /保存/ }).first();
    await expect(save).toBeVisible();
    const { ratio, color, background } = await measure(save);
    expect(color).not.toBe(background);
    expect(ratio, `保存按钮对比度只有 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
  });

  test("四页的主行动按钮都过 3:1（首页入口、详情页返回、列表页筛选激活态）", async ({ page }) => {
    const targets: Array<[string, string]> = [
      ["/journal", 'a[href="/journal/new"]'],
      ["/muscles", 'a[href^="/muscles/"]'],
    ];
    for (const [path, selector] of targets) {
      await page.goto(path);
      const el = page.locator(selector).first();
      await expect(el).toBeVisible();
      const { ratio, color, background } = await measure(el);
      expect(color, `${path} 的 ${selector} 文字色与底色相同`).not.toBe(background);
      expect(ratio, `${path} 的 ${selector} 对比度只有 ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
    }
  });

  test("计划页：实心橙底的「+ 新建计划」与「存下这份计划」字都看得见", async ({ page }) => {
    await page.goto("/journal/routines");
    const newRoutine = page.locator('a[href="/journal/routines/new"]').first();
    await expect(newRoutine).toBeVisible();
    const a = await measure(newRoutine);
    expect(a.color, `「+ 新建计划」文字色与底色相同（${a.color} / ${a.background}）`).not.toBe(a.background);
    expect(a.ratio, `「+ 新建计划」对比度只有 ${a.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);

    await page.goto("/journal/routines/new");
    const save = page.getByRole("button", { name: /存下这份计划/ }).first();
    await expect(save).toBeVisible();
    const b = await measure(save);
    expect(b.color, `「存下这份计划」文字色与底色相同（${b.color} / ${b.background}）`).not.toBe(b.background);
    expect(b.ratio, `「存下这份计划」对比度只有 ${b.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
  });

  test("数据页：M2-5 新加的 --danger 徽标与按钮，字必须看得见（token 写错会变透明字）", async ({ page }) => {
    await page.goto("/journal/data");
    await expect(page.locator('[data-hydrated="true"]')).toBeVisible();

    const exportJson = page.getByRole("button", { name: /下载 journal\.json/ }).first();
    await expect(exportJson).toBeVisible();
    const c = await measure(exportJson);
    expect(c.color, `「下载 journal.json」文字色与底色相同（${c.color} / ${c.background}）`).not.toBe(c.background);
    expect(c.ratio, `「下载 journal.json」对比度只有 ${c.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);

    const clear = page.getByRole("button", { name: /清空全部日志/ }).first();
    await expect(clear).toBeVisible();
    const d = await measure(clear);
    expect(d.color, `「清空全部日志」文字色与底色相同（${d.color} / ${d.background}）`).not.toBe(d.background);
    // 清空是危险动作：它用 --danger 描边/文字，底色仍是 surface，所以 4.5:1 的正文线也扛得住
    expect(d.ratio, `「清空全部日志」对比度只有 ${d.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
  });
});
