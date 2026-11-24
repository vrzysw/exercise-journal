// 临时诊断脚本（不进 src/，不属于产品代码）
// 用途：用真实布局测出横向溢出元素，并统一出图。
import puppeteer from "puppeteer-core";
import path from "node:path";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = "D:\\exercise\\.shots";

const routes = process.argv[2]
  ? process.argv[2].split(",")
  : ["/", "/muscles", "/equipment", "/nutrition", "/journal", "/disclaimer"];

const widths = [390, 768, 1440];

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});

for (const w of widths) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
  for (const route of routes) {
    await page.goto(BASE + route, { waitUntil: "networkidle2", timeout: 60000 });
    const diag = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const bad = [];
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.right > vw + 1 || r.left < -1) {
          const tag = el.tagName.toLowerCase();
          const cls = (el.getAttribute("class") || "").slice(0, 70);
          bad.push(`${tag}.${cls} → right=${Math.round(r.right)} w=${Math.round(r.width)}`);
        }
      }
      return {
        vw,
        scrollW: document.documentElement.scrollWidth,
        bodyW: document.body.scrollWidth,
        bad: bad.slice(0, 8),
        badCount: bad.length,
      };
    });
    const flag = diag.scrollW > diag.vw + 1 ? "OVERFLOW" : "ok";
    console.log(
      `[${String(w).padEnd(4)}] ${route.padEnd(13)} vw=${diag.vw} scrollW=${diag.scrollW} ${flag}`,
    );
    if (diag.badCount) {
      console.log(`        ${diag.badCount} 个元素越界：`);
      diag.bad.forEach((b) => console.log(`        - ${b}`));
    }
  }
  const shot = path.join(OUT, `home-${w}.png`);
  await page.goto(BASE + "/", { waitUntil: "networkidle2" });
  await page.screenshot({ path: shot, fullPage: w < 768 });
  console.log(`        shot → ${shot}`);
  await page.close();
}

await browser.close();
