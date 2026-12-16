/**
 * 传播素材包（M12-5）：截图 + 15 秒竖屏录屏 + 文案落盘。
 *
 * 和 shoot-about.mjs 一样，素材来自 build 后的真实页面，不靠人工截图：
 *   - 1440×900：首页、/promo、/about（复用 public/about 的三张真实页面图）
 *   - 390 宽手机视口 @2x：/promo、首页
 *   - 15 秒竖屏录屏（390×844，webm）：在 /promo 上从首屏慢慢滚到收尾 CTA
 *
 * 用法：
 *   1) npm run build
 *   2) 另开终端：node node_modules/next/dist/bin/next start -p 3100
 *   3) node scripts/shoot-press.mjs
 * 可选：BASE_URL=http://127.0.0.1:3000 node scripts/shoot-press.mjs
 *
 * 输出（覆盖 public/press/）：
 *   screenshots/01-home-1440.png     02-promo-1440.png     03-about-1440.png
 *   screenshots/04-progress-1440.png 05-journal-1440.png    06-muscles-1440.png
 *   screenshots/07-promo-390.png     08-home-390.png
 *   promo-15s.webm
 * 文案与素材清单见 docs/39-press-kit.md。
 */
import { chromium } from "playwright";
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const OUT = "public/press";
const SHOTS = path.join(OUT, "screenshots");
const VIDEO_DIR = path.join(OUT, ".video-tmp");
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";

mkdirSync(SHOTS, { recursive: true });
rmSync(VIDEO_DIR, { recursive: true, force: true });
mkdirSync(VIDEO_DIR, { recursive: true });

const checks = [];
function check(file, minKb) {
  if (!existsSync(file)) throw new Error(`缺少 ${file}`);
  const kb = Math.round(statSync(file).size / 1024);
  if (kb < minKb) throw new Error(`${file} 只有 ${kb} KB，像是没渲染出来`);
  checks.push(`${path.relative(OUT, file)}  ${kb} KB`);
}

try {
  console.log(`抓图目标：${BASE}`);

  // ── 1) 桌面 1440×900 ──
  const desktop = await chromium.launch({ channel: CHANNEL });
  const dctx = await desktop.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: "zh-CN",
  });
  const dp = await dctx.newPage();

  await dp.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await dp.waitForTimeout(600);
  await dp.screenshot({ path: path.join(SHOTS, "01-home-1440.png") });
  console.log("  ✓ 01-home-1440.png");

  await dp.goto(`${BASE}/promo`, { waitUntil: "networkidle" });
  await dp.waitForTimeout(1800); // 首屏入场动效播完
  await dp.screenshot({ path: path.join(SHOTS, "02-promo-1440.png") });
  console.log("  ✓ 02-promo-1440.png");

  await dp.goto(`${BASE}/about`, { waitUntil: "networkidle" });
  await dp.waitForTimeout(600);
  await dp.screenshot({ path: path.join(SHOTS, "03-about-1440.png") });
  console.log("  ✓ 03-about-1440.png");
  await desktop.close();

  // 复用 /about 的三张真实页面图（同一批，不重复拍）
  copyFileSync("public/about/progress.png", path.join(SHOTS, "04-progress-1440.png"));
  copyFileSync("public/about/journal.png", path.join(SHOTS, "05-journal-1440.png"));
  copyFileSync("public/about/muscles.png", path.join(SHOTS, "06-muscles-1440.png"));
  console.log("  ✓ 04–06 复用 public/about（progress / journal / muscles）");

  // ── 2) 手机视口 390×844 @2x：/promo 与首页，外加 15 秒竖屏录屏 ──
  const mobile = await chromium.launch({ channel: CHANNEL });
  const mctx = await mobile.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
  });
  const mp = await mctx.newPage();

  await mp.goto(`${BASE}/promo`, { waitUntil: "networkidle" });
  await mp.waitForTimeout(1800);
  await mp.screenshot({ path: path.join(SHOTS, "07-promo-390.png") });
  console.log("  ✓ 07-promo-390.png");

  await mp.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await mp.waitForTimeout(600);
  await mp.screenshot({ path: path.join(SHOTS, "08-home-390.png") });
  console.log("  ✓ 08-home-390.png");
  await mctx.close();
  await mobile.close();

  // 录屏：单独一个带 recordVideo 的上下文
  const rec = await chromium.launch({ channel: CHANNEL });
  const vctx = await rec.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
    recordVideo: { dir: VIDEO_DIR, size: { width: 390, height: 844 } },
  });
  const vp = await vctx.newPage();
  await vp.goto(`${BASE}/promo`, { waitUntil: "networkidle" });
  await vp.waitForTimeout(1200);
  // 慢慢往下滚：约 12 秒滚完，再加 1.5 秒停在收尾 CTA，总长 ≈ 15 秒
  for (let i = 0; i < 14; i++) {
    await vp.mouse.wheel(0, 460);
    await vp.waitForTimeout(760);
  }
  await vp.waitForTimeout(1600);
  const video = vp.video();
  await vp.close();
  await vctx.close();
  if (!video) throw new Error("Playwright 没有产出录屏（recordVideo 未生效）");
  const webm = path.join(OUT, "promo-15s.webm");
  await video.saveAs(webm);
  await rec.close();
  rmSync(VIDEO_DIR, { recursive: true, force: true });
  console.log("  ✓ promo-15s.webm");

  // ── 3) 落盘自检 ──
  for (const f of [
    "01-home-1440.png",
    "02-promo-1440.png",
    "03-about-1440.png",
    "04-progress-1440.png",
    "05-journal-1440.png",
    "06-muscles-1440.png",
    "07-promo-390.png",
    "08-home-390.png",
  ]) {
    check(path.join(SHOTS, f), 20);
  }
  check(webm, 60);
  console.log("全部素材：");
  for (const line of checks) console.log(`  ${line}`);
} finally {
  // 录屏临时目录成功时已删；失败时也清掉，避免脏文件进仓库
  rmSync(VIDEO_DIR, { recursive: true, force: true });
}
