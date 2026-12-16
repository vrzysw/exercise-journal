/**
 * 拍 /about 用的三张「真实页面」截图（M12-1）。
 *
 * 为什么放进仓库而不是随手截：
 *   /about 里明说「三张截图都拍自本站的真实页面，不是设计稿」。人工截图会过期——
 *   页面改了、截图还是旧的；这个脚本在 build 之后重跑一遍即可，`tests/unit/promo.test.ts`
 *   会检查三张图存在且是 1440×900。
 *
 * 用法：
 *   1) npm run build
 *   2) 另开终端：node node_modules/next/dist/bin/next start -p 3100
 *   3) node scripts/shoot-about.mjs
 *   可选：BASE_URL=http://127.0.0.1:3000 node scripts/shoot-about.mjs
 *
 * 输出（覆盖 public/about/）：
 *   muscles.png   — /muscles/pectoralis-major：胸大肌详情 + 3D 定位
 *   journal.png   — /journal/new：填好一组（杠铃深蹲 60 kg × 8 次 × 3 组）
 *   progress.png  — /journal/progress：先在本机记 3 次真记录，进度页才有真实数据
 *                   （示例数据 demo- 前缀不进统计，所以必须自己记）
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, statSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const OUT = "public/about";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";
mkdirSync(OUT, { recursive: true });

/** 相对今天偏移 N 天的 YYYY-MM-DD（按本地时区，sv-SE 恰好是这个格式） */
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString("sv-SE");
};

const browser = await chromium.launch({ channel: CHANNEL });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  locale: "zh-CN",
});
const page = await ctx.newPage();

/** 在「记一笔」填一条并保存；保存后会跳到记录详情页 */
async function newWorkout({ date, session, weight, reps, sets }) {
  await page.goto(`${BASE}/journal/new`, { waitUntil: "networkidle" });
  await page.locator("#set-weight-0").waitFor({ timeout: 15000 });
  await page.locator('input[placeholder="下肢 · 蹲"]').fill(session);
  await page.locator('input[type="date"]').fill(date);
  await page.locator("form select").first().selectOption("x-back-squat");
  await page.locator("#set-weight-0").fill(String(weight));
  await page.locator("[data-set-row]").first().locator('input[type="number"]').first().fill(String(reps));
  for (let i = 1; i < sets; i++) {
    await page.getByRole("button", { name: "+ 复制上一组" }).click();
  }
  await page.getByRole("button", { name: "保存这次训练" }).click();
  await page.waitForURL(/\/journal\/workout\//, { timeout: 20000 });
  await page.waitForLoadState("networkidle");
}

try {
  console.log(`抓图目标：${BASE}`);

  // ── 1) 进度页：先记 3 次真记录（同一个动作，重量递增），再截图 ──
  const sessions = [
    { date: day(-13), session: "下肢 · 蹲", weight: 50, reps: 8, sets: 3 },
    { date: day(-6), session: "下肢 · 蹲", weight: 55, reps: 8, sets: 3 },
    { date: day(0), session: "下肢 · 蹲", weight: 60, reps: 8, sets: 3 },
  ];
  for (const s of sessions) {
    await newWorkout(s);
    console.log(`  已记一笔：${s.date} ${s.session} ${s.weight}kg × ${s.reps} × ${s.sets}`);
  }

  await page.goto(`${BASE}/journal/progress`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800); // 进度面板客户端算完周报/纪录墙再拍
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}/progress.png` });
  console.log(`  ✓ ${OUT}/progress.png`);

  // ── 2) 记一笔：填好一组，不保存（拍的是录入中的样子） ──
  await page.goto(`${BASE}/journal/new`, { waitUntil: "networkidle" });
  await page.locator("#set-weight-0").waitFor({ timeout: 15000 });
  await page.locator('input[placeholder="下肢 · 蹲"]').fill("下肢 · 蹲");
  await page.locator("form select").first().selectOption("x-back-squat");
  await page.locator("#set-weight-0").fill("60");
  await page.locator("[data-set-row]").first().locator('input[type="number"]').first().fill("8");
  await page.getByRole("button", { name: "+ 复制上一组" }).click();
  await page.getByRole("button", { name: "+ 复制上一组" }).click();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}/journal.png` });
  console.log(`  ✓ ${OUT}/journal.png`);

  // ── 3) 肌肉详情：等 3D 模型加载并渲染完 ──
  await page.goto(`${BASE}/muscles/pectoralis-major`, { waitUntil: "networkidle" });
  const embed = page.locator("[data-muscle-3d-embed]");
  await embed.scrollIntoViewIfNeeded();
  await page.waitForTimeout(6000); // 模型约 1.2 MB，加载 + 首帧渲染
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/muscles.png` });
  console.log(`  ✓ ${OUT}/muscles.png`);

  for (const name of ["muscles", "journal", "progress"]) {
    const file = `${OUT}/${name}.png`;
    if (!existsSync(file)) throw new Error(`缺少 ${file}`);
    const kb = Math.round(statSync(file).size / 1024);
    if (kb < 20) throw new Error(`${file} 只有 ${kb} KB，像是没渲染出来`);
    console.log(`  ${name}.png  ${kb} KB`);
  }
} finally {
  await browser.close();
}
