/**
 * 生成 PWA 图标（M4-1）：`npm run icons`
 *
 * 为什么要脚本而不是塞手工导出的 PNG：图标与 `src/app/icon.svg` 是同一份图案，
 * 手导一次就再也对不上了。这里用 Playwright 打开 SVG 按尺寸截图，**产物可重现**。
 *
 * maskable 版本额外留 10% 安全边（Android 会把图标裁成圆形/圆角方形，
 * 边距不够的话那个橙色方框会被切掉角）。
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BROWSER = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const SVG = path.resolve("src/app/icon.svg");
const OUT = path.resolve("public/icons");

const TARGETS = [
  { file: "icon-192.png", size: 192, pad: 0 },
  { file: "icon-512.png", size: 512, pad: 0 },
  { file: "icon-maskable-512.png", size: 512, pad: 0.1 },
];

const svg = fs.readFileSync(SVG, "utf8");
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
try {
  for (const target of TARGETS) {
    const inner = Math.round(target.size * (1 - target.pad * 2));
    const page = await browser.newPage({ viewport: { width: target.size, height: target.size } });
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:#0B0B0C;display:grid;place-items:center;width:${target.size}px;height:${target.size}px">
         <div style="width:${inner}px;height:${inner}px">${svg.replace('width="', 'width="')}</div>
       </body></html>`,
    );
    await page.evaluate(() => {
      const el = document.querySelector("svg");
      if (el) {
        el.setAttribute("width", "100%");
        el.setAttribute("height", "100%");
      }
    });
    await page.screenshot({ path: path.join(OUT, target.file) });
    await page.close();
    console.log(`✓ ${target.file} (${target.size}×${target.size}${target.pad ? " · maskable 留边" : ""})`);
  }
} finally {
  await browser.close();
}
