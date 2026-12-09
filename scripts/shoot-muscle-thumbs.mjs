/**
 * 肌肉卡片的 3D 缩略图生成器（一次性脚本）。
 *
 * 为什么是截图：解剖台是 WebGL，卡片只需要「这块肌肉在人体哪里」的静态一眼图；
 * 截图比每张卡片都加载 three.js 便宜得多（预算：60 张 ≈ 2 MB）。
 *
 * 两个坑（2026-12-07 踩过）：
 * 1. 解剖台的「正面/背面」按钮和模型朝向是反的 —— 点「背面」看到的是胸口，
 *    所以 FRONT_VIEW 的肌肉点 back、BACK_VIEW 的肌肉点 front。
 * 2. 高亮包围盒必须只在 canvas 里找：整块 stage 的截图会把工具条/accent 按钮
 *    也算成「橙色」，裁切就会偏到左上角。
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.THUMB_BASE ?? "http://127.0.0.1:3100";
const OUT = path.resolve("public/muscles/thumbs");
const SIZE = { width: 260, height: 320 };

const BACK_VIEW =
  /(latissimus|trapezius|rhomboid|erector|multifidus|levator|teres|infraspinatus|supraspinatus|subscapularis|serratus-posterior|quadratus-lumborum|glute|hamstring|semitendinosus|semimembranosus|biceps-femoris|gastrocnemius|soleus|plantaris|triceps|anconeus)/;

function readSlugs() {
  const source = fs.readFileSync("src/data/mock/muscles.ts", "utf8");
  return [...source.matchAll(/slug:\s*"([a-z0-9-]+)"/g)].map((m) => m[1]);
}

async function fitBox(page, canvas) {
  const rect = await canvas.boundingBox();
  if (!rect) return null;
  const shot = await page.screenshot({ clip: rect });
  const dataUrl = `data:image/png;base64,${shot.toString("base64")}`;
  const found = await page.evaluate(async (url) => {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob());
    const scratch = document.createElement("canvas");
    scratch.width = bitmap.width;
    scratch.height = bitmap.height;
    const ctx = scratch.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, scratch.width, scratch.height);
    let hits = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r > 120 && r > g * 1.5 && r > b * 1.5) {
          hits += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return { hits, minX, minY, maxX, maxY, width, height };
  }, dataUrl);
  if (!found || found.hits < 40) return null;

  const scale = found.width / rect.width;
  const bx = found.minX / scale;
  const by = found.minY / scale;
  const bw = (found.maxX - found.minX) / scale;
  const bh = (found.maxY - found.minY) / scale;
  const height = Math.min(rect.height, Math.max(170, bh * 2.2, bw * 1.5, 240));
  const width = Math.min(rect.width, (height * SIZE.width) / SIZE.height);
  const x = rect.x + Math.max(0, Math.min(bx + bw / 2 - width / 2, rect.width - width));
  const y = rect.y + Math.max(0, Math.min(by + bh / 2 - height / 2, rect.height - height));
  return { x, y, width, height };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const onlyArg = process.argv.find((arg) => arg.startsWith("--only="));
  const only = onlyArg ? onlyArg.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean) : null;
  const slugs = readSlugs().filter((slug) => (only ? only.includes(slug) : true));
  if (only && slugs.length === 0) {
    console.log("没有匹配的 slug，检查 --only= 后面的名字（slug 见 src/data/mock/muscles.ts）");
    return;
  }
  if (only) console.log(`只重拍 ${slugs.length} 张：${slugs.join(", ")}`);
  const browser = await chromium.launch({ channel: "msedge" });
  const context = await browser.newContext({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  let done = 0;

  for (const slug of slugs) {
    try {
      await page.goto(`${BASE}/muscles/atlas?focus=${slug}`, { waitUntil: "networkidle" });
      await page.waitForFunction(
        () => document.querySelector("[data-atlas-3d-focus]")?.getAttribute("data-atlas-3d-phase") === "ready",
        null,
        { timeout: 45000 },
      );
      await page.evaluate((view) => {
        const auto = document.querySelector("[data-atlas-3d-auto]");
        if (auto instanceof HTMLElement && auto.getAttribute("aria-pressed") === "true") auto.click();
        const btn = document.querySelector(`[data-atlas-3d-view-button="${view}"]`);
        if (btn instanceof HTMLElement) btn.click();
        document.querySelector("[data-atlas-3d-focus]")?.scrollIntoView({ block: "center" });
      }, BACK_VIEW.test(slug) ? "front" : "back");
      await page.waitForTimeout(1300);

      const canvas = page.locator("[data-atlas-3d-focus] canvas").first();
      const clip = await fitBox(page, canvas);
      if (!clip) {
        console.log("no box", slug);
        continue;
      }
      await page.screenshot({ path: path.join(OUT, `${slug}.jpg`), type: "jpeg", quality: 82, clip });
      done += 1;
      if (done % 10 === 0) console.log(`${done}/${slugs.length}`);
    } catch (error) {
      console.log("fail", slug, String(error).slice(0, 160));
    }
  }

  await browser.close();
  console.log(`完成 ${done}/${slugs.length}`);
}

await main();
