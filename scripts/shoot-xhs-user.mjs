/**
 * 小红书配图 · 使用者视角版（2026-12-17 起，替代 xhs-01 旧版）。
 *
 * 背景：旧版 xhs-01（重品牌 + 二维码 + 图内网址 + 评论区链接）被平台判定
 * 「笔记存在外部平台信息或联系方式」→ 限制推荐和搜索。按用户建议改走「使用者视角」：
 *   - 口吻：一个健身小白自己做的功课，不是品牌官号
 *   - 配图：Pexels 免费授权健身房实拍图（按 Pexels License，免署名；记录在 docs/41）+ 站内真实页面截图
 *   - 不出现二维码、网址、品牌 logo 封面、「去搜/链接在评论」等导流话术
 *
 * 依赖（缺了会自动补）：
 *   - .cache/xhs-photos/<pexels-id>.jpg   从 images.pexels.com 下载（不入库）
 *   - .cache/xhs-shots/*.png              线上站页面截图（nodes 脚本在 .cache/xhs-shots/shoot.mjs，不入库）
 * 输出：public/press/xhs-user/xhs-01b-{1..5}-*.png（1080×1440）+ profile-bg.jpg
 * 用法：node scripts/shoot-xhs-user.mjs
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const PHOTOS = ".cache/xhs-photos";
const SHOTS = ".cache/xhs-shots";
const OUT = "public/press/xhs-user";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";
const W = 1080;
const H = 1440;

for (const d of [PHOTOS, SHOTS, OUT]) mkdirSync(d, { recursive: true });

/** Pexels 免费授权图（免署名、可商用/可修改）；只用 3 张，均为健身房题材。 */
const PHOTO_IDS = {
  dumbbellRack: 6389886,
  weightPlates: 27810162,
  treadmill: 1954524,
};
const ensurePhoto = async (id) => {
  const file = path.join(PHOTOS, `${id}.jpg`);
  if (existsSync(file)) return file;
  const res = await fetch(`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`);
  if (!res.ok) throw new Error(`Pexels ${id} 下载失败：${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
};

/** 线上站真实页面截图（缺了就去抓）。 */
const SITE = "https://www.exercise-journal.com";
const SHOT_PAGES = {
  equipment: "/equipment",
  latPulldown: "/equipment/lat-pulldown",
  legPress: "/equipment/leg-press",
  legCurl: "/equipment/leg-curl-machine",
};
const ensureShots = async (browser) => {
  const missing = Object.entries(SHOT_PAGES).filter(([k]) => !existsSync(path.join(SHOTS, `${k}.png`)));
  if (!missing.length) return;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "zh-CN", colorScheme: "dark" });
  const page = await ctx.newPage();
  for (const [key, p] of missing) {
    await page.goto(SITE + p, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(2200);
    await page.screenshot({ path: path.join(SHOTS, `${key}.png`) });
    console.log("  captured", key, "←", SITE + p);
  }
  await ctx.close();
};

const dataUri = (file, mime) => `data:${mime};base64,${readFileSync(file).toString("base64")}`;
const img = (file) => dataUri(file, file.endsWith(".jpg") ? "image/jpeg" : "image/png");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; }
  body { font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
  :root { --paper: #f6f1e8; --ink: #1b1916; --accent: #ff5a1f; --deep: #c2410c; --muted: #7a7166; --surface: #fffdf9; --line: #e6ddcf; }
  .card { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: var(--paper); color: var(--ink); padding: 56px 60px 54px; display: flex; flex-direction: column; }
  .card.dark { padding: 0; background: #0d0c0b; color: #fff; }
  .top { display: flex; justify-content: space-between; align-items: center; font-size: 26px; letter-spacing: .04em; color: var(--muted); }
  .kicker { display: inline-flex; align-items: center; gap: 12px; }
  .kicker i { width: 14px; height: 14px; background: var(--accent); display: inline-block; }
  .h1 { font-size: 82px; font-weight: 900; letter-spacing: -.02em; line-height: 1.08; margin-top: 20px; }
  .sub { font-size: 37px; line-height: 1.4; color: #4a443c; margin-top: 10px; }
  .sub b { color: var(--deep); font-weight: 800; }
  .hl { background: linear-gradient(transparent 58%, #ffd666 58%); padding: 0 4px; }
  .label { font-size: 31px; font-weight: 800; color: var(--deep); letter-spacing: .04em; margin-top: 34px; display: flex; align-items: center; gap: 10px; }
  ol.steps { list-style: none; margin-top: 6px; }
  ol.steps li { display: flex; gap: 16px; font-size: 34px; line-height: 1.38; padding: 11px 0; border-bottom: 1.5px dashed var(--line); }
  ol.steps li:last-child { border-bottom: 0; }
  ol.steps .n { flex: 0 0 auto; font-weight: 900; color: var(--accent); font-size: 31px; padding-top: 4px; }
  .warn { background: #fff1ea; border-left: 8px solid var(--accent); border-radius: 0 16px 16px 0; padding: 20px 26px 22px; margin-top: 26px; }
  .warn .label { margin-top: 0; }
  .warn ul { list-style: none; margin-top: 8px; }
  .warn li { font-size: 32px; line-height: 1.45; padding: 6px 0; display: flex; gap: 12px; }
  .warn li::before { content: "✕"; color: var(--accent); font-weight: 900; flex: 0 0 auto; }
  .shot { margin-top: auto; border-radius: 20px; overflow: hidden; border: 5px solid #fff; box-shadow: 0 10px 30px rgba(40,30,20,.16); background: #111; }
  .shot img { display: block; width: 100%; height: 400px; object-fit: cover; object-position: top left; }
  .cap { font-size: 25px; color: var(--muted); margin-top: 12px; text-align: right; }
  .cap b { color: #4a443c; }
  /* 封面 */
  .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 40%; }
  .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(8,7,6,.72) 0%, rgba(8,7,6,.18) 34%, rgba(8,7,6,.55) 62%, rgba(8,7,6,.94) 100%); }
  .cover-top { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; padding: 56px 60px 0; font-size: 27px; letter-spacing: .05em; color: #e9e2d6; }
  .chip { background: var(--accent); color: #150d08; font-weight: 800; padding: 8px 20px; border-radius: 999px; font-size: 27px; letter-spacing: .02em; }
  .cover-body { position: relative; z-index: 2; margin-top: auto; padding: 0 60px 62px; }
  .cover-title { font-size: 104px; font-weight: 900; line-height: 1.14; letter-spacing: -.02em; text-shadow: 0 4px 24px rgba(0,0,0,.45); }
  .cover-title em { font-style: normal; color: var(--accent); }
  .cover-sub { margin-top: 28px; font-size: 41px; line-height: 1.42; color: #f2ede4; font-weight: 500; }
  .cover-sub b { color: #ffd666; font-weight: 800; }
  .cover-foot { margin-top: 34px; font-size: 27px; color: #cbc3b5; letter-spacing: .08em; }
  .ptag { font-size: 25px; color: #b9b1a4; letter-spacing: .08em; }
  /* 第 5 张：网站卡 */
  .band { margin-top: 22px; border-radius: 20px; overflow: hidden; height: 200px; }
  .band img { width: 100%; height: 100%; object-fit: cover; object-position: center 62%; display: block; }
  .site-h { font-size: 62px; font-weight: 900; line-height: 1.16; margin-top: 20px; letter-spacing: -.01em; }
  .site-h em { font-style: normal; color: var(--deep); }
  .shot.big { margin-top: 22px; }
  .shot.big img { height: 330px; }
  ul.pts { list-style: none; margin-top: 20px; }
  ul.pts li { font-size: 31px; line-height: 1.42; padding: 7px 0; display: flex; gap: 12px; }
  ul.pts li::before { content: "·"; color: var(--accent); font-weight: 900; font-size: 40px; line-height: 1; }
  ul.pts b { color: var(--deep); }
  .site-foot { margin-top: auto; background: var(--surface); border: 2px dashed #d9cfbd; border-radius: 18px; padding: 20px 26px; font-size: 31px; line-height: 1.45; }
  .site-foot span { display: block; font-size: 26px; color: var(--muted); margin-top: 6px; }
`;

const STEPS = {
  latPulldown: {
    title: "高位下拉器",
    tag: "高位下拉器",
    target: "背阔肌 + 肱二头肌",
    photo: "latPulldown",
    steps: ["调整腿垫高度，让大腿被稳稳压住", "握距略宽于肩，正握，手腕保持中立", "起始时手臂伸直但肩胛不上提"],
    dont: ["不要拉到颈后：肩关节外旋位下拉容易损伤", "身体后仰不超过 15°，避免用腰发力"],
  },
  legPress: {
    title: "腿举机",
    tag: "腿举机",
    target: "股四头肌 + 臀大肌",
    photo: "legPress",
    steps: ["座椅靠背调到与手柄能轻松够到的位置", "双脚与肩同宽踩在踏板中部，脚尖略外展", "确认安全限位卡杆在起始位"],
    dont: ["膝盖不要锁死：锁死承重全压在关节上", "下放过深会让骨盆后倾、腰椎离开靠背", "回放时始终握住安全手柄"],
  },
  legCurl: {
    title: "腿弯举机",
    tag: "腿弯举机",
    target: "股二头肌、半腱肌、半膜肌",
    photo: "legCurl",
    steps: ["俯卧或坐姿版本都要让膝关节对准转轴", "踝垫压在小腿跟上方，不要压跟腱上", "髋部贴紧垫面，避免抬臀借力"],
    dont: ["腘绳肌拉伤多发生下放太快，离心段控制 2 秒以上", "腰部不要塌成反弓，腹部收紧"],
  },
};

const machineCard = (key, idx) => {
  const m = STEPS[key];
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>新手器械笔记 · ${String(idx).padStart(2, "0")} / ${m.tag}</span><span>第 ${idx} 台</span></div>
    <div class="h1">${esc(m.title)}</div>
    <div class="sub">练 <b>${esc(m.target)}</b>，我查到的是这样调的 👇</div>
    <div class="label">上机怎么调</div>
    <ol class="steps">${m.steps.map((s, i) => `<li><span class="n">0${i + 1}</span><span>${esc(s)}</span></li>`).join("")}</ol>
    <div class="warn">
      <div class="label">先别做</div>
      <ul>${m.dont.map((s) => `<li><span>${esc(s)}</span></li>`).join("")}</ul>
    </div>
    <div class="shot"><img src="${img(path.join(SHOTS, `${m.photo}.png`))}" alt=""></div>
    <div class="cap">↑ 我查的页面长这样 · <b>EXERCISE 健身知识库</b></div>
  </div></body></html>`;
};

const coverHtml = (photos) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card dark">
    <img class="bg" src="${img(photos.dumbbellRack)}" alt="">
    <div class="shade"></div>
    <div class="cover-top"><span class="chip">健身小白笔记 · 01</span><span class="ptag">图 / Pexels</span></div>
    <div class="cover-body">
      <div class="cover-title">第一次去健身房<br>先别急着<em>上器械</em></div>
      <div class="cover-sub">我把最常碰到的 <b>3 台</b> 搞懂了<br>怎么调、练哪、<b>先别做什么</b>，都整理好了👇</div>
      <div class="cover-foot">纯分享 ｜ 一个健身小白的自用笔记</div>
    </div>
  </div></body></html>`;

const siteHtml = (photos) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>最后说下我在哪查的</span><span>纯分享</span></div>
    <div class="site-h">一个免费的健身知识库<br>叫 <em>EXERCISE</em></div>
    <div class="band"><img src="${img(photos.weightPlates)}" alt=""></div>
    <div class="shot big"><img src="${img(path.join(SHOTS, "equipment.png"))}" alt=""></div>
    <ul class="pts">
      <li><span><b>40 台器械</b> + 120 个动作，每台都写了怎么调、练哪、先别做什么</span></li>
      <li><span><b>60 块肌肉</b>能转着看 3D 位置，还能反查关联动作</span></li>
      <li><span>不用注册，手机也能开（还有饮食库和训练日志）</span></li>
    </ul>
    <div class="site-foot">下次去健身房，我就照着这张清单练了 💪<span>纯分享；身体不适或有伤病，先问医生哦。</span></div>
  </div></body></html>`;

const browser = await chromium.launch({ channel: CHANNEL });
try {
  // 1) 依赖图
  const photos = {};
  for (const [k, id] of Object.entries(PHOTO_IDS)) photos[k] = await ensurePhoto(id);
  await ensureShots(browser);

  // 2) 渲染
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: "zh-CN" });
  const cards = [
    { file: "xhs-01b-1-cover.png", html: coverHtml(photos), min: 120 },
    { file: "xhs-01b-2-lat-pulldown.png", html: machineCard("latPulldown", 1), min: 90 },
    { file: "xhs-01b-3-leg-press.png", html: machineCard("legPress", 2), min: 90 },
    { file: "xhs-01b-4-leg-curl.png", html: machineCard("legCurl", 3), min: 90 },
    { file: "xhs-01b-5-site.png", html: siteHtml(photos), min: 90 },
  ];
  const rows = [];
  for (const c of cards) {
    await page.setContent(c.html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const file = path.join(OUT, c.file);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
    if (!existsSync(file)) throw new Error(`缺少 ${file}`);
    const kb = Math.round(statSync(file).size / 1024);
    if (kb < c.min) throw new Error(`${c.file} 只有 ${kb} KB（<${c.min}），像没渲染出来`);
    rows.push(`  ${c.file}  ${kb} KB`);
  }

  // 3) 主页背景（1500×1000 裁切；账号改成使用者视角后，背景可选这张健身房实拍）
  const bgPage = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1, locale: "zh-CN" });
  await bgPage.setContent(`<!doctype html><html><head><style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:1500px;height:1000px;overflow:hidden}img{width:100%;height:100%;object-fit:cover;object-position:center 45%;display:block}</style></head><body><img src="${img(photos.weightPlates)}"></body></html>`, { waitUntil: "load" });
  await bgPage.waitForTimeout(120);
  await bgPage.screenshot({ path: path.join(OUT, "profile-bg.jpg"), type: "jpeg", quality: 88 });
  rows.push(`  profile-bg.jpg  ${Math.round(statSync(path.join(OUT, "profile-bg.jpg")).size / 1024)} KB`);

  console.log(`共 ${rows.length} 张：`);
  for (const r of rows) console.log(r);
} finally {
  await browser.close();
}
