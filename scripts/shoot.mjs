/**
 * 三档截图 + 画廊：一次把 8 个页面 × 390 / 768 / 1440 拍成首屏 + 整页，
 * 再生成一个可切换视口的 index.html（点图看原图）。
 *
 * 为什么要有这个脚本：M1-5 收工时靠它抓到「+ 记一笔」橙底橙字的真 bug ——
 * `audit:layout` 只查横向溢出，查不出「字是不是消失了」。
 *
 * 用法：
 *   1) npm run build
 *   2) 另开一个终端：node node_modules/next/dist/bin/next start -p 3100
 *   3) npm run shots            # 输出到 .shots/shot-<时间戳>/
 *      BASE_URL=http://127.0.0.1:3000 npm run shots   # 也可以对 dev 跑
 *
 * 注意：.shots/ 已在 .gitignore 里 —— 截图是复核材料，不进仓库。
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const WIDTHS = [390, 768, 1440];
const PAGES = [
  ["home", "首页", "/"],
  ["muscles", "肌肉库", "/muscles"],
  ["muscle-detail", "肌肉详情（胸大肌）", "/muscles/pectoralis-major"],
  ["exercises", "动作库", "/exercises"],
  ["equipment", "器械库", "/equipment"],
  ["nutrition", "健身用餐", "/nutrition"],
  ["meal-detail", "餐食详情（减脂早餐）", "/nutrition/meals/cut-breakfast"],
  ["journal-new", "记一笔", "/journal/new"],
  ["journal-progress", "训练进度", "/journal/progress"],
];

const stamp = new Date()
  .toLocaleString("sv-SE", { hour12: false })
  .replace(" ", "-")
  .replace(/[:]/g, "");
const OUT = `.shots/shot-${stamp}`;
mkdirSync(OUT, { recursive: true });

console.log(`抓图目标：${BASE}`);
console.log(`输出目录：${OUT}`);

const browser = await chromium.launch({ channel: "msedge" });
const captured = [];

for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const [key, label, path] of PAGES) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    for (const kind of ["fold", "full"]) {
      const name = kind === "fold" ? `${key}-${width}-fold.png` : `${key}-${width}.png`;
      await page.screenshot({ path: `${OUT}/${name}`, fullPage: kind === "full" });
      captured.push({ key, label, width, kind, name });
    }
    console.log(`  ${path} @${width}`);
  }
  await ctx.close();
}
await browser.close();

const kb = (name) => Math.round(statSync(`${OUT}/${name}`).size / 1024);
const card = (c) => `
  <figure class="card" data-width="${c.width}">
    <a href="${c.name}" target="_blank" rel="noreferrer">
      <img src="${c.name}" alt="${c.label} ${c.width}px ${c.kind === "fold" ? "首屏" : "整页"}" loading="lazy" />
    </a>
    <figcaption><strong>${c.label}</strong><span>${c.width}px · ${c.kind === "fold" ? "首屏" : "整页"} · ${kb(c.name)} KB</span></figcaption>
  </figure>`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>exercise · 三档截图 ${stamp}</title>
<style>
  :root { color-scheme: dark; --bg:#0b0b0c; --surface:#151517; --line:#2a2a2e; --text:#f2f2f3; --muted:#9a9aa2; --accent:#ff5a1f; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:14px/1.55 ui-sans-serif, system-ui, "Segoe UI", "Microsoft YaHei", sans-serif; }
  header { position:sticky; top:0; z-index:10; background:rgba(11,11,12,.92); backdrop-filter:blur(8px); border-bottom:1px solid var(--line); padding:14px 24px; display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
  h1 { font-size:15px; margin:0 12px 0 0; }
  h1 small { color:var(--muted); font-weight:400; margin-left:8px; }
  .tabs { display:flex; gap:6px; }
  button { background:transparent; border:1px solid var(--line); color:var(--muted); padding:5px 12px; font:inherit; font-size:12px; cursor:pointer; }
  button[aria-pressed="true"] { border-color:var(--accent); color:#0b0b0c; background:var(--accent); }
  .hint { color:var(--muted); font-size:12px; margin-left:auto; }
  main { padding:20px 24px 60px; display:grid; grid-template-columns:repeat(auto-fill, minmax(300px,1fr)); gap:20px; }
  .card { margin:0; border:1px solid var(--line); background:var(--surface); }
  .card img { display:block; width:100%; height:auto; background:#111; }
  figcaption { display:flex; justify-content:space-between; gap:12px; padding:8px 10px; font-size:12px; border-top:1px solid var(--line); color:var(--muted); }
  figcaption strong { color:var(--text); font-weight:600; }
  body[data-filter="390"] .card:not([data-width="390"]),
  body[data-filter="768"] .card:not([data-width="768"]),
  body[data-filter="1440"] .card:not([data-width="1440"]) { display:none; }
</style>
</head>
<body data-filter="all">
<header>
  <h1>exercise · 三档截图<small>${stamp} · ${BASE}</small></h1>
  <div class="tabs" role="group" aria-label="视口筛选">
    <button data-filter="all" aria-pressed="true">全部 ${captured.length}</button>
    ${WIDTHS.map((w) => `<button data-filter="${w}" aria-pressed="false">${w}px · ${captured.filter((c) => c.width === w).length}</button>`).join("")}
  </div>
  <span class="hint">点图看原图（整页图会很长）</span>
</header>
<main>${captured.map(card).join("")}</main>
<script>
  const body = document.body;
  for (const btn of document.querySelectorAll("button[data-filter]")) {
    btn.addEventListener("click", () => {
      body.dataset.filter = btn.dataset.filter;
      for (const b of document.querySelectorAll("button[data-filter]")) b.setAttribute("aria-pressed", String(b === btn));
    });
  }
</script>
</body>
</html>`;

writeFileSync(`${OUT}/index.html`, html, "utf8");
console.log(`\n画廊：${OUT}/index.html（${captured.length} 张）`);
if (!existsSync(`${OUT}/index.html`)) process.exitCode = 1;
