/**
 * 生成分享卡（og:image）到 public/og/*.png（M12-4）。
 *
 * 为什么是脚本 + 提交 PNG，而不是用 next/og 在运行时画：
 *   next/og 的默认字体不含中文，中文会变豆腐块；要中文就得带一份中文字体进包，
 *   动辄几 MB。分享卡又不是每次都变，一次性渲染成 PNG 提交最省。
 *
 * 用法：node scripts/gen-og.mjs            # 全量生成 6 张
 *       node scripts/gen-og.mjs --only=home
 * 本机需要 Edge（与 e2e 同一通道）；CI 不需要跑它——PNG 已提交。
 */
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const OUT_DIR = path.resolve("public/og");
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice("--only=".length);

const CARDS = {
  home: {
    kicker: "EXERCISE · 健身知识库",
    title: ["先读懂身体，", "再动。"],
    sub: "给健身新手的「先查后练」工具：查得清、记得下、看得见。",
    stats: ["440 知识条目", "60 块肌肉 · 3D", "免注册就能记"],
  },
  muscles: {
    kicker: "人体肌肉 · 3D 图谱",
    title: ["每块肌肉，", "练的是哪个动作。"],
    sub: "60 块肌肉、120 个动作。有出处的写清出处，没校对的明说待校对。",
    stats: ["60 块肌肉", "60 块 3D 模型", "120 个动作"],
  },
  equipment: {
    kicker: "健身器械",
    title: ["这台器械，", "练的是哪块肌肉。"],
    sub: "40 台器械：阻力类型、目标肌群、调节步骤与安全注意。",
    stats: ["40 台器械", "双向检索", "家用 / 替代"],
  },
  exercises: {
    kicker: "训练动作",
    title: ["120 个动作，", "练哪里、怎么做。"],
    sub: "按动作模式与运动平面查阅，每个动作都有要点与关联肌群。",
    stats: ["120 个动作", "6 类动作模式", "关联肌肉·器械"],
  },
  nutrition: {
    kicker: "健身用餐",
    title: ["200 条食物，", "宏量有出处。"],
    sub: "每条食物都可追溯到 USDA FoodData Central 条目，不是手拍的数字。",
    stats: ["200 条食物", "20 组餐食", "USDA 出处"],
  },
  journal: {
    kicker: "健身日志",
    title: ["今天练了什么，", "记一笔。"],
    sub: "不用注册就能记；登录后同步云端，断网也能继续，随时导出 JSON。",
    stats: ["免注册", "离线可用", "导出 JSON"],
  },
  promo: {
    kicker: "为什么做这个网站 · EXERCISE",
    title: ["先读懂身体，", "再动。"],
    sub: "不是又一个健身 App：先把肌肉、器械、动作查清楚，再把每一次训练记下来。",
    stats: ["440 条知识", "60 块肌肉 · 3D", "免注册就能用"],
  },
};

const FONT_STACK = `"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Segoe UI", system-ui, sans-serif`;
const MONO_STACK = `"Cascadia Mono", Consolas, "SF Mono", Menlo, monospace`;

function html(card) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" /><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1200px; height: 630px; overflow: hidden; }
  body {
    background: #0B0B0C;
    color: #F2F2F3;
    font-family: ${FONT_STACK};
    position: relative;
  }
  .grid {
    position: absolute; inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,.055) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,.055) 1px, transparent 1px);
    background-size: 60px 60px;
    mask-image: linear-gradient(to bottom, rgba(0,0,0,.9), rgba(0,0,0,.25));
  }
  .glow {
    position: absolute; right: -140px; top: -180px; width: 620px; height: 620px;
    background: radial-gradient(circle, rgba(255,90,31,.28), transparent 62%);
  }
  .wrap {
    position: relative; height: 100%; padding: 64px 72px 56px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .top { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 14px; font-family: ${MONO_STACK}; font-size: 20px; letter-spacing: .16em; color: #F2F2F3; }
  .mark { width: 14px; height: 14px; background: #FF5A1F; }
  .kicker { font-size: 22px; color: #9A9AA2; letter-spacing: .08em; }
  .title { font-size: 92px; line-height: 1.04; font-weight: 900; letter-spacing: -.03em; }
  .title .dot { color: #FF5A1F; }
  .sub { margin-top: 26px; font-size: 27px; line-height: 1.5; color: #9A9AA2; max-width: 900px; }
  .bottom { display: flex; align-items: flex-end; justify-content: space-between; border-top: 1px solid #2A2A2E; padding-top: 26px; }
  .stats { display: flex; gap: 42px; }
  .stat { display: flex; flex-direction: column; gap: 6px; }
  .stat b { font-family: ${MONO_STACK}; font-size: 26px; font-weight: 700; }
  .stat span { font-size: 17px; color: #9A9AA2; }
  .url { font-family: ${MONO_STACK}; font-size: 20px; color: #9A9AA2; }
  .url b { color: #FF5A1F; }
</style></head><body>
  <div class="grid"></div><div class="glow"></div>
  <div class="wrap">
    <div class="top">
      <div class="brand"><span class="mark"></span>EXERCISE</div>
      <div class="kicker">${card.kicker}</div>
    </div>
    <div>
      <div class="title">${card.title[0]}<br />${card.title[1].replace("。", '<span class="dot">。</span>')}</div>
      <div class="sub">${card.sub}</div>
    </div>
    <div class="bottom">
      <div class="stats">
        ${card.stats.map((s) => `<div class="stat"><b>${s}</b></div>`).join("")}
      </div>
      <div class="url"><b>exercise-journal</b>.vercel.app</div>
    </div>
  </div>
</body></html>`;
}

const browser = await chromium.launch(process.env.CI ? {} : { channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await mkdir(OUT_DIR, { recursive: true });

const names = ONLY ? [ONLY] : Object.keys(CARDS);
for (const name of names) {
  const card = CARDS[name];
  if (!card) throw new Error(`未知分享卡: ${name}`);
  await page.setContent(html(card), { waitUntil: "load" });
  const out = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log(`✓ ${path.relative(process.cwd(), out)}`);
}
await browser.close();
