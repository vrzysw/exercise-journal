/**
 * 多平台素材 · 站内真实页面截图（暗色主题）。
 * 输出：.cache/mp-shots/*.png（中间产物，不入库；入库的是由它们排版出的 promo/multiplatform 卡片）。
 * 用法：node scripts/shoot-mp-shots.mjs
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const OUT = ".cache/mp-shots";
mkdirSync(OUT, { recursive: true });
const BASE = process.env.SITE_BASE ?? "https://www.exercise-journal.com";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";

const SHOTS = [
  { name: "home", url: "/", w: 1440, h: 900, wait: 900 },
  { name: "promo", url: "/promo", w: 1440, h: 900, wait: 1200 },
  { name: "about", url: "/about", w: 1440, h: 900, wait: 900 },
  { name: "muscles", url: "/muscles", w: 1440, h: 900, wait: 2600 },
  { name: "muscle-pectoralis", url: "/muscles/pectoralis-major", w: 1440, h: 900, wait: 3200 },
  { name: "equipment", url: "/equipment", w: 1440, h: 900, wait: 900 },
  { name: "equipment-lat", url: "/equipment/lat-pulldown", w: 1440, h: 900, wait: 900 },
  { name: "equipment-legpress", url: "/equipment/leg-press", w: 1440, h: 900, wait: 900 },
  { name: "equipment-legcurl", url: "/equipment/leg-curl-machine", w: 1440, h: 900, wait: 900 },
  { name: "exercises", url: "/exercises", w: 1440, h: 900, wait: 900 },
  { name: "journal-new", url: "/journal/new", w: 1440, h: 900, wait: 900 },
  { name: "journal-progress", url: "/journal/progress", w: 1440, h: 900, wait: 900 },
  { name: "home-mobile", url: "/", w: 390, h: 844, wait: 900 },
  { name: "muscle-mobile", url: "/muscles/pectoralis-major", w: 390, h: 844, wait: 3200 },
  { name: "progress-mobile", url: "/journal/progress", w: 390, h: 844, wait: 900 },
];

const browser = await chromium.launch({ channel: CHANNEL, headless: true });
try {
  for (const s of SHOTS) {
    const ctx = await browser.newContext({
      viewport: { width: s.w, height: s.h },
      colorScheme: "dark",
      deviceScaleFactor: 1,
      locale: "zh-CN",
    });
    const page = await ctx.newPage();
    await page.goto(BASE + s.url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(s.wait);
    await page.screenshot({ path: `${OUT}/${s.name}.png`, clip: { x: 0, y: 0, width: s.w, height: s.h } });
    console.log("shot", s.name);
    await ctx.close();
  }
} finally {
  await browser.close();
}
