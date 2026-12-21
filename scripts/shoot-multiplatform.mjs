/**
 * 多平台推广 · 图卡渲染（2026-12-22）。
 * 每个平台一套视觉语言，不共用同一张模板：
 *   - X：1600×900 深色编辑风（大字 + 站内真实截图 + 要点胶囊）
 *   - Instagram：1080×1350 4:5 衬线英文 carousel（5 张）
 *   - 抖音封面：1080×1440 3:4 粗黑中文
 *   - TikTok / YouTube Shorts 封面：1080×1920 9:16
 *   - YouTube 缩略图：1280×720；B站封面：1920×1080
 *   - 微博：1080×1080 方图（4 张）
 *   - 知乎：1600×900 浅色图文卡（3 张）
 *
 * 输入：.cache/mp-shots/*（站内暗色截图）、.cache/xhs-photos/*（Pexels 实拍）、public/about/* 与 public/press/screenshots/*
 * 输出：promo/multiplatform/<platform>/*.png
 * 用法：node scripts/shoot-multiplatform.mjs
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";
const ROOT = "promo/multiplatform";
const SHOTS = ".cache/mp-shots";
const PHOTOS = ".cache/xhs-photos";
const OUT = {
  x: `${ROOT}/x`,
  ig: `${ROOT}/instagram`,
  douyin: `${ROOT}/douyin`,
  tiktok: `${ROOT}/tiktok`,
  yt: `${ROOT}/youtube`,
  bili: `${ROOT}/bilibili`,
  weibo: `${ROOT}/weibo`,
  zhihu: `${ROOT}/zhihu`,
};
for (const d of Object.values(OUT)) mkdirSync(d, { recursive: true });

const uri = (p) => {
  const abs = path.resolve(p);
  const mime = abs.endsWith(".jpg") || abs.endsWith(".jpeg") ? "image/jpeg" : "image/png";
  return `data:${mime};base64,${readFileSync(abs).toString("base64")}`;
};
const P = (id) => uri(`${PHOTOS}/${id}.jpg`);
const SH = (name) => uri(`${SHOTS}/${name}.png`);

const ORANGE = "#ff5a1f";
const INK = "#0b0a09";
const CREAM = "#f3efe6";

const doc = (css, body) => `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  html, body { overflow:hidden; background:#0b0a09; -webkit-font-smoothing:antialiased; }
  ${css}
</style></head><body>${body}</body></html>`;

const SANS = `"Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif`;
const HEI = `"Microsoft YaHei", "PingFang SC", "SimHei", sans-serif`;
const SERIF = `Georgia, "Times New Roman", "Songti SC", serif`;
const HAND = `"FZShuTi", "KaiTi", "STKaiti", cursive`;

const brand = (light = false) => `<div class="brand"><span class="sq"></span><span>EXERCISE</span><span class="cn">健身知识库</span></div>`;

const cards = [];
const add = (out, file, w, h, html) => cards.push({ out, file, w, h, html });

/* ============================================================
 * 1) X / Twitter — 1600×900 深色编辑风，3 张
 * ============================================================ */
const xCss = `
  html, body { width:1600px; height:900px; }
  body { font-family:${SANS}; color:#f3efe6; background:#0b0a09; }
  .card { position:relative; width:1600px; height:900px; overflow:hidden;
    background:
      radial-gradient(900px 520px at 88% 8%, rgba(255,90,31,.16), transparent 70%),
      radial-gradient(700px 500px at 0% 100%, rgba(255,90,31,.07), transparent 70%),
      #0b0a09; }
  .grid { position:absolute; inset:0; background-image:linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px); background-size:64px 64px; }
  .brand { position:absolute; left:76px; top:56px; display:flex; align-items:center; gap:12px; font-size:26px; font-weight:800; letter-spacing:.16em; }
  .brand .sq { width:20px; height:20px; background:${ORANGE}; display:inline-block; }
  .brand .cn { font-family:${HEI}; font-weight:400; letter-spacing:.04em; color:#a89f92; font-size:22px; margin-left:4px; }
  .url { position:absolute; right:76px; top:60px; font-size:21px; color:#8d8578; letter-spacing:.06em; font-family:ui-monospace, Consolas, monospace; }
  .kicker { position:absolute; left:78px; top:150px; font-size:22px; letter-spacing:.22em; color:${ORANGE}; font-weight:700; }
  .num { position:absolute; right:78px; bottom:52px; font-size:20px; color:#7d7568; font-family:ui-monospace, Consolas, monospace; letter-spacing:.1em; }
  .left { position:absolute; left:78px; top:220px; width:700px; }
  .title { font-size:94px; line-height:1.02; font-weight:900; letter-spacing:-.02em; }
  .title em { font-style:normal; color:${ORANGE}; }
  .sub { margin-top:34px; font-size:31px; line-height:1.5; color:#b7aea0; max-width:680px; }
  .chips { position:absolute; left:78px; bottom:92px; display:flex; flex-wrap:wrap; gap:12px; width:700px; }
  .chip { border:1px solid #3b352e; border-radius:999px; padding:11px 20px; font-size:23px; color:#d8d1c5; background:rgba(255,255,255,.025); }
  .shot { position:absolute; right:56px; top:200px; width:800px; border-radius:18px; overflow:hidden; border:1px solid #3b352e; background:#12100e; box-shadow:0 34px 90px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.02) inset; transform:rotate(1.2deg); }
  .shot .bar { height:42px; display:flex; align-items:center; gap:8px; padding:0 16px; background:#171512; border-bottom:1px solid #2a2621; }
  .shot .bar i { width:11px; height:11px; border-radius:50%; background:#3a352f; display:inline-block; }
  .shot .bar span { margin-left:10px; font-size:17px; color:#8d8578; font-family:ui-monospace, Consolas, monospace; }
  .shot img { display:block; width:100%; height:auto; }
  .glow { position:absolute; right:120px; bottom:40px; width:460px; height:70px; background:rgba(255,90,31,.35); filter:blur(60px); border-radius:50%; }
`;

const xCard = ({ kicker, num, title, sub, chips, shot, shotUrl }) => doc(xCss, `
  <div class="card">
    <div class="grid"></div>
    ${brand()}
    <div class="url">${shotUrl}</div>
    <div class="kicker">${kicker}</div>
    <div class="left">
      <div class="title">${title}</div>
      <div class="sub">${sub}</div>
    </div>
    <div class="chips">${chips.map((c) => `<span class="chip">${c}</span>`).join("")}</div>
    <div class="glow"></div>
    <div class="shot">
      <div class="bar"><i></i><i></i><i></i><span>${shotUrl}</span></div>
      <img src="${shot}">
    </div>
    <div class="num">${num}</div>
  </div>`);

add(OUT.x, "card-1-atlas.png", 1600, 900, xCard({
  kicker: "01 / 03 · MUSCLE ATLAS",
  num: "1 / 3",
  title: `60 muscles.<br><em>Rotate.</em> Tap.<br>Learn.`,
  sub: `A 3D atlas for people who'd rather understand than guess. Tap any muscle for origins, insertion, innervation and related exercises.`,
  chips: ["60 muscles", "3D rotate & zoom", "origins · insertion · innervation", "verified vs. to-check labels"],
  shot: uri("public/press/screenshots/06-muscles-1440.png"),
  shotUrl: "exercise-journal.com/muscles",
}));
add(OUT.x, "card-2-machines.png", 1600, 900, xCard({
  kicker: "02 / 03 · EQUIPMENT LIBRARY",
  num: "2 / 3",
  title: `40 machines.<br><em>Setup steps,</em><br>not guesswork.`,
  sub: `Target muscles, adjustment steps, safety notes and alternatives — written as editorial notes, not copied from gym manuals.`,
  chips: ["40 machines", "3-step setup", "safety notes", "alternatives"],
  shot: SH("equipment-lat"),
  shotUrl: "exercise-journal.com/equipment/lat-pulldown",
}));
add(OUT.x, "card-3-journal.png", 1600, 900, xCard({
  kicker: "03 / 03 · TRAINING JOURNAL",
  num: "3 / 3",
  title: `A journal with<br><em>no signup.</em><br>Yours to export.`,
  sub: `Log sets, see weekly progress and records. Data stays on your device; login is optional sync; export JSON whenever you want.`,
  chips: ["no login wall", "local-first", "export JSON", "optional sync"],
  shot: uri("public/about/progress.png"),
  shotUrl: "exercise-journal.com/journal/progress",
}));

/* ============================================================
 * 2) Instagram — 1080×1350 4:5 衬线英文 carousel（5 张）
 * ============================================================ */
const igCss = `
  html, body { width:1080px; height:1350px; }
  body { font-family:${SANS}; color:#fff; }
  .card { position:relative; width:1080px; height:1350px; overflow:hidden; background:#111; }
  .bg { position:absolute; inset:0; }
  .bg img { width:100%; height:100%; object-fit:cover; display:block; }
  .veil { position:absolute; inset:0; }
  .top { position:absolute; left:64px; right:64px; top:56px; display:flex; justify-content:space-between; align-items:center; z-index:5; }
  .ex { display:flex; align-items:center; gap:10px; font-size:22px; letter-spacing:.22em; font-weight:700; }
  .ex i { width:16px; height:16px; background:${ORANGE}; display:block; }
  .tag { font-family:${HEI}; font-size:24px; color:rgba(255,255,255,.82); letter-spacing:.06em; }
  .bottom { position:absolute; left:64px; right:64px; bottom:64px; z-index:5; }
  .k { font-size:24px; letter-spacing:.26em; font-weight:700; color:#ffd27a; margin-bottom:18px; }
  .h { font-family:${SERIF}; font-weight:700; font-size:96px; line-height:1.02; letter-spacing:-.01em; text-shadow:0 4px 26px rgba(0,0,0,.5); }
  .h em { font-style:italic; color:#ffb26b; }
  .s { margin-top:26px; font-size:32px; line-height:1.4; color:rgba(255,255,255,.9); max-width:780px; text-shadow:0 2px 12px rgba(0,0,0,.6); }
  .swipe { position:absolute; right:64px; top:50%; transform:translateY(-50%); z-index:6; writing-mode:vertical-rl; font-size:22px; letter-spacing:.34em; color:rgba(255,255,255,.75); }
  .dots { position:absolute; left:64px; bottom:34px; display:flex; gap:9px; z-index:7; }
  .dots i { width:9px; height:9px; border-radius:50%; background:rgba(255,255,255,.35); }
  .dots i.on { background:#fff; width:26px; border-radius:6px; }

  /* step slide */
  .step { position:absolute; inset:0; z-index:4; padding:64px; display:flex; flex-direction:column; justify-content:flex-end; }
  .no { font-family:${SERIF}; font-style:italic; font-size:150px; line-height:.9; color:#ffb26b; text-shadow:0 6px 30px rgba(0,0,0,.5); }
  .st { font-family:${SERIF}; font-weight:700; font-size:92px; line-height:1; letter-spacing:.01em; margin-top:8px; text-shadow:0 4px 26px rgba(0,0,0,.55); }
  .tgt { font-size:28px; letter-spacing:.16em; color:#ffd27a; text-transform:uppercase; margin-top:18px; font-weight:700; }
  .list { margin-top:30px; display:flex; flex-direction:column; gap:14px; }
  .li { display:flex; gap:16px; font-size:34px; line-height:1.32; color:#fff; text-shadow:0 2px 12px rgba(0,0,0,.7); }
  .li b { color:#ffb26b; font-family:${SERIF}; font-style:italic; font-size:36px; min-width:34px; }
  .skip { margin-top:26px; font-size:29px; line-height:1.4; color:#fff; background:rgba(255,90,31,.88); display:inline-block; align-self:flex-start; padding:12px 22px; border-radius:10px; font-weight:700; }
  .skip span { font-weight:400; opacity:.95; }

  /* cta slide */
  .cta { background:radial-gradient(720px 520px at 80% 0%, rgba(255,90,31,.22), transparent 70%), #0b0a09; }
  .cta .gridbg { position:absolute; inset:0; background-image:linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px); background-size:60px 60px; }
  .cta .inner { position:absolute; inset:0; padding:60px; display:flex; flex-direction:column; justify-content:flex-end; }
  .cta .shots { position:absolute; left:60px; right:60px; top:150px; height:520px; }
  .cta .fr { position:absolute; border-radius:14px; overflow:hidden; border:1px solid #3b352e; background:#12100e; box-shadow:0 26px 60px rgba(0,0,0,.55); }
  .cta .fr img { display:block; width:100%; height:auto; }
  .cta .f1 { left:0; top:20px; width:520px; transform:rotate(-2.2deg); }
  .cta .f2 { right:0; top:150px; width:470px; transform:rotate(2.4deg); }
  .cta .h { font-size:80px; }
  .cta .s { font-size:30px; max-width:920px; }
  .cta .pill { display:inline-flex; gap:12px; align-items:center; margin-top:28px; background:${ORANGE}; color:#0b0a09; font-weight:800; font-size:32px; padding:18px 34px; border-radius:999px; align-self:flex-start; }
  .cta .fine { margin-top:20px; font-size:23px; color:#8d8578; }
`;

const igDots = (n) => `<div class="dots">${[1, 2, 3, 4, 5].map((i) => `<i class="${i === n ? "on" : ""}"></i>`).join("")}</div>`;
const igCover = () => doc(igCss, `
  <div class="card">
    <div class="bg"><img src="${P(13106809)}" style="object-position:50% 30%"></div>
    <div class="veil" style="background:linear-gradient(180deg, rgba(8,7,6,.55) 0%, rgba(8,7,6,.10) 32%, rgba(8,7,6,.78) 72%, rgba(8,7,6,.96) 100%)"></div>
    <div class="top"><div class="ex"><i></i>EXERCISE</div><div class="tag">GYM 101 · 01</div></div>
    <div class="swipe">SWIPE →</div>
    <div class="bottom">
      <div class="k">SAVE THIS FOR YOUR FIRST GYM DAY</div>
      <div class="h">First gym day?<br>Learn these <em>3 machines</em> first.</div>
      <div class="s">Setup. Target muscles. The one thing to skip.</div>
    </div>
    ${igDots(1)}
  </div>`);
add(OUT.ig, "carousel-1.png", 1080, 1350, igCover());

const igStep = ({ n, photo, pos, no, name, target, steps, skip, dots }) => doc(igCss, `
  <div class="card">
    <div class="bg"><img src="${P(photo)}" style="object-position:${pos}"></div>
    <div class="veil" style="background:linear-gradient(180deg, rgba(8,7,6,.45) 0%, rgba(8,7,6,.12) 30%, rgba(8,7,6,.80) 62%, rgba(8,7,6,.97) 100%)"></div>
    <div class="top"><div class="ex"><i></i>EXERCISE</div><div class="tag">GYM 101 · 0${n}</div></div>
    <div class="swipe">SWIPE →</div>
    <div class="step">
      <div class="no">0${n}</div>
      <div class="st">${name}</div>
      <div class="tgt">${target}</div>
      <div class="list">${steps.map((s, i) => `<div class="li"><b>${i + 1}</b><span>${s}</span></div>`).join("")}</div>
      <div class="skip">SKIP <span>· ${skip}</span></div>
    </div>
    ${igDots(dots)}
  </div>`);
add(OUT.ig, "carousel-2.png", 1080, 1350, igStep({
  n: 2, photo: 13965343, pos: "50% 35%",
  no: "01", name: "LAT PULLDOWN", target: "back · lats + biceps",
  steps: ["Thighs locked under the pad", "Grip slightly wider than shoulders", "Shoulders down — pull to your chest"],
  skip: "pulling behind your neck", dots: 2,
}));
add(OUT.ig, "carousel-3.png", 1080, 1350, igStep({
  n: 3, photo: 34433960, pos: "50% 40%",
  no: "02", name: "LEG PRESS", target: "quads + glutes",
  steps: ["Back pressed against the pad", "Feet shoulder-width, mid-platform", "Knees soft — never lock them out"],
  skip: "going so deep your hips lift", dots: 3,
}));
add(OUT.ig, "carousel-4.png", 1080, 1350, igStep({
  n: 4, photo: 14983277, pos: "50% 25%",
  no: "03", name: "LEG CURL", target: "hamstrings",
  steps: ["Knees aligned with the pivot", "Pad just above your heels", "2 seconds down — no dropping"],
  skip: "arching your lower back", dots: 4,
}));
const igCta = () => doc(igCss, `
  <div class="card cta">
    <div class="gridbg"></div>
    <div class="top"><div class="ex"><i></i>EXERCISE</div><div class="tag">GYM 101 · 05</div></div>
    <div class="shots">
      <div class="fr f1"><img src="${uri("public/press/screenshots/06-muscles-1440.png")}"></div>
      <div class="fr f2"><img src="${uri("public/about/journal.png")}"></div>
    </div>
    <div class="inner">
      <div class="k">THE FULL GUIDE IS FREE</div>
      <div class="h">60 muscles in 3D.<br>40 machines. <em>0 signups.</em></div>
      <div class="s">Rotate the muscle atlas, check machine setup steps and safety notes, log your sets — all free, no account needed.</div>
      <div class="pill">🔗 Full guide → link in bio</div>
      <div class="fine">Save this · share it with your gym buddy 🤍 &nbsp;·&nbsp; Not medical advice.</div>
    </div>
    ${igDots(5)}
  </div>`);
add(OUT.ig, "carousel-5.png", 1080, 1350, igCta());

/* ============================================================
 * 3) 抖音封面 1080×1440（3:4 粗黑中文）
 * ============================================================ */
const coverCss = (w, h) => `
  html, body { width:${w}px; height:${h}px; }
  body { font-family:${HEI}; color:#fff; }
  .card { position:relative; width:${w}px; height:${h}px; overflow:hidden; background:#0c0b0a; }
  .bg { position:absolute; inset:0; }
  .bg img { width:100%; height:100%; object-fit:cover; display:block; }
  .veil { position:absolute; inset:0; background:linear-gradient(180deg, rgba(8,7,6,.55) 0%, rgba(8,7,6,.12) 30%, rgba(8,7,6,.72) 60%, rgba(8,7,6,.97) 100%); }
  .pill { position:absolute; left:56px; top:52px; background:${ORANGE}; color:#0b0a09; font-weight:900; font-size:34px; padding:12px 26px; border-radius:8px; transform:rotate(-2deg); }
  .foot { position:absolute; left:56px; bottom:44px; right:56px; display:flex; justify-content:space-between; align-items:center; font-size:26px; color:rgba(243,239,230,.78); }
  .foot b { color:#fff; font-weight:700; }
  .big { position:absolute; left:56px; right:56px; bottom:148px; z-index:5; }
  .t { font-weight:900; font-size:118px; line-height:1.14; letter-spacing:.01em; text-shadow:0 6px 0 rgba(0,0,0,.25), 0 12px 40px rgba(0,0,0,.55); }
  .t em { font-style:normal; color:#ffb02e; }
  .s { margin-top:26px; font-size:42px; line-height:1.45; font-weight:500; color:#f6efe2; text-shadow:0 2px 12px rgba(0,0,0,.7); }
  .s b { color:#ffd27a; font-weight:700; }
  .st { position:absolute; z-index:6; }
`;

add(OUT.douyin, "cover.png", 1080, 1440, doc(coverCss(1080, 1440), `
  <div class="card">
    <div class="bg"><img src="${P(13106809)}" style="object-position:50% 28%"></div>
    <div class="veil"></div>
    <div class="pill">健身小白记录 · 01</div>
    <div class="st" style="right:68px; top:210px; font-size:112px; line-height:1; filter:drop-shadow(0 8px 14px rgba(0,0,0,.35))">😭</div>
    <div class="big">
      <div class="t">第一次去健身房<br>我在器械区<br><em>罚站了十分钟</em></div>
      <div class="s">3 台最常碰到的器械：<b>怎么调 · 练哪 · 先别做啥</b><br>我都记下来了，姐妹们自取👇</div>
    </div>
    <div class="foot"><span><b>纯分享</b> ｜ 一个健身小白的自用笔记</span><span>#先查后练</span></div>
  </div>`));

/* ============================================================
 * 4) TikTok 封面 1080×1920 + YouTube Shorts 封面 1080×1920
 * ============================================================ */
const vCoverCss = `
  html, body { width:1080px; height:1920px; }
  body { font-family:${SANS}; color:#fff; }
  .card { position:relative; width:1080px; height:1920px; overflow:hidden; background:#0c0b0a; }
  .bg { position:absolute; inset:0; }
  .bg img { width:100%; height:100%; object-fit:cover; display:block; }
  .veil { position:absolute; inset:0; }
  .top { position:absolute; left:58px; right:58px; top:84px; display:flex; justify-content:space-between; align-items:center; z-index:5; }
  .ex { display:flex; gap:10px; align-items:center; font-size:27px; font-weight:800; letter-spacing:.2em; }
  .ex i { width:18px; height:18px; background:${ORANGE}; display:block; }
  .tt { position:absolute; left:58px; right:58px; bottom:300px; z-index:5; }
  .k { font-size:34px; letter-spacing:.18em; font-weight:800; color:#ffd27a; margin-bottom:22px; text-shadow:0 2px 12px rgba(0,0,0,.6); }
  .h { font-weight:900; font-size:118px; line-height:1.02; letter-spacing:-.01em; text-shadow:0 6px 0 rgba(0,0,0,.26), 0 14px 44px rgba(0,0,0,.6); }
  .h em { font-style:normal; color:${ORANGE}; -webkit-text-stroke: 0; }
  .h .y { color:#ffd23f; }
  .s { margin-top:30px; font-size:42px; line-height:1.42; font-weight:600; color:#f6efe2; text-shadow:0 2px 12px rgba(0,0,0,.7); }
  .s b { color:#ffd27a; }
  .cta { position:absolute; left:58px; right:58px; bottom:150px; z-index:5; display:flex; gap:14px; flex-wrap:wrap; }
  .cta span { border:2px solid rgba(255,255,255,.5); border-radius:999px; padding:12px 24px; font-size:30px; font-weight:700; background:rgba(8,7,6,.4); backdrop-filter:blur(4px); }
  .cta span.o { background:${ORANGE}; border-color:${ORANGE}; color:#0b0a09; }
  .dots { position:absolute; left:58px; right:58px; bottom:92px; z-index:5; display:flex; align-items:center; justify-content:space-between; font-size:25px; color:rgba(243,239,230,.76); }
  .dots b { color:#fff; }
`;

add(OUT.tiktok, "cover.png", 1080, 1920, doc(vCoverCss, `
  <div class="card">
    <div class="bg"><img src="${P(34433960)}" style="object-position:50% 42%"></div>
    <div class="veil" style="background:linear-gradient(180deg, rgba(8,7,6,.62) 0%, rgba(8,7,6,.18) 34%, rgba(8,7,6,.72) 62%, rgba(8,7,6,.98) 100%)"></div>
    <div class="top"><div class="ex"><i></i>EXERCISE</div><div style="font-size:25px;color:rgba(255,255,255,.8);letter-spacing:.12em">GYM 101</div></div>
    <div class="tt">
      <div class="k">POV: YOUR FIRST DAY AT THE GYM</div>
      <div class="h">Every machine<br>looks like a<br><em>spaceship</em> 🛸</div>
      <div class="s">Learn these <b>3</b> first — setup, target muscles &<br>the one thing to skip.</div>
    </div>
    <div class="cta"><span class="o">→ Watch</span><span>Save for gym day</span><span>Beginner-friendly</span></div>
    <div class="dots"><span><b>EXERCISE</b> · free fitness knowledge base</span><span>not medical advice</span></div>
  </div>`));

add(OUT.yt, "short-cover.png", 1080, 1920, doc(vCoverCss, `
  <div class="card">
    <div class="bg"><img src="${P(13106809)}" style="object-position:50% 25%"></div>
    <div class="veil" style="background:linear-gradient(180deg, rgba(8,7,6,.66) 0%, rgba(8,7,6,.16) 32%, rgba(8,7,6,.70) 60%, rgba(8,7,6,.98) 100%)"></div>
    <div class="top"><div class="ex"><i></i>EXERCISE</div><div style="font-size:25px;color:rgba(255,255,255,.8);letter-spacing:.12em">BEGINNER GUIDE</div></div>
    <div class="tt">
      <div class="k">FIRST TIME AT THE GYM?</div>
      <div class="h">Learn these <span class="y">3</span><br>machines<br>before you<br>touch anything.</div>
      <div class="s">Lat pulldown · Leg press · Leg curl<br><b>Free guide + 3D muscle atlas in description.</b></div>
    </div>
    <div class="cta"><span class="o">▶ Watch</span><span>Beginner-friendly</span><span>No signup</span></div>
    <div class="dots"><span><b>EXERCISE</b> · free fitness knowledge base</span><span>not medical advice</span></div>
  </div>`));

/* ============================================================
 * 5) YouTube 缩略图 1280×720
 * ============================================================ */
const ytCss = `
  html, body { width:1280px; height:720px; }
  body { font-family:${SANS}; color:#fff; }
  .card { position:relative; width:1280px; height:720px; overflow:hidden; background:#0b0a09; }
  .bg { position:absolute; inset:0; }
  .bg img { width:100%; height:100%; object-fit:cover; object-position:50% 26%; display:block; filter:brightness(.82); }
  .veil { position:absolute; inset:0; background:linear-gradient(90deg, rgba(8,7,6,.94) 0%, rgba(8,7,6,.86) 42%, rgba(8,7,6,.35) 72%, rgba(8,7,6,.55) 100%); }
  .in { position:absolute; inset:0; padding:58px 64px; display:flex; flex-direction:column; justify-content:center; }
  .k { display:inline-flex; align-self:flex-start; background:${ORANGE}; color:#0b0a09; font-weight:900; font-size:27px; padding:9px 20px; border-radius:7px; letter-spacing:.04em; transform:rotate(-1.6deg); }
  .h { margin-top:26px; font-weight:900; font-size:106px; line-height:1.02; letter-spacing:-.015em; text-shadow:0 6px 0 rgba(0,0,0,.3), 0 12px 40px rgba(0,0,0,.6); }
  .h em { font-style:normal; color:#ffd23f; }
  .h .o { color:${ORANGE}; }
  .s { margin-top:26px; font-size:35px; line-height:1.42; color:#f3efe6; font-weight:600; text-shadow:0 2px 10px rgba(0,0,0,.7); max-width:760px; }
  .s b { color:#ffd27a; }
  .chips { margin-top:24px; display:flex; gap:12px; }
  .chips span { border:2px solid rgba(255,255,255,.42); border-radius:999px; padding:9px 20px; font-size:24px; font-weight:700; background:rgba(8,7,6,.45); }
  .badge { position:absolute; right:46px; bottom:40px; background:rgba(8,7,6,.72); border:1px solid rgba(255,255,255,.2); border-radius:12px; padding:14px 20px; text-align:right; font-size:22px; line-height:1.4; color:#e7e1d6; }
  .badge b { display:block; font-size:25px; color:#fff; letter-spacing:.08em; }
  .badge .cn { font-family:${HEI}; color:#a89f92; font-size:20px; }
`;
add(OUT.yt, "thumbnail.png", 1280, 720, doc(ytCss, `
  <div class="card">
    <div class="bg"><img src="${P(13106809)}"></div>
    <div class="veil"></div>
    <div class="in">
      <div class="k">FIRST GYM DAY · BEGINNER GUIDE</div>
      <div class="h">Learn these <em>3</em><br>machines <span class="o">FIRST</span></div>
      <div class="s">Lat pulldown · Leg press · Leg curl<br><b>Setup, target muscles & what to skip.</b></div>
      <div class="chips"><span>💪 No signup</span><span>🆓 Free guide</span><span>🧠 3D muscle atlas</span></div>
    </div>
    <div class="badge"><b>EXERCISE</b><span class="cn">健身知识库 · 先查后练</span></div>
  </div>`));

/* ============================================================
 * 6) B站封面 1920×1080
 * ============================================================ */
const biliCss = `
  html, body { width:1920px; height:1080px; }
  body { font-family:${HEI}; color:#fff; }
  .card { position:relative; width:1920px; height:1080px; overflow:hidden; background:#0b0a09; }
  .bg { position:absolute; inset:0; }
  .bg img { width:100%; height:100%; object-fit:cover; object-position:50% 26%; display:block; }
  .veil { position:absolute; inset:0; background:linear-gradient(90deg, rgba(8,7,6,.95) 0%, rgba(8,7,6,.88) 40%, rgba(8,7,6,.34) 72%, rgba(8,7,6,.5) 100%); }
  .in { position:absolute; left:86px; top:96px; right:86px; }
  .tag { display:inline-block; background:${ORANGE}; color:#0b0a09; font-weight:900; font-size:40px; padding:10px 26px; border-radius:8px; letter-spacing:.03em; transform:rotate(-1.4deg); }
  .h { margin-top:38px; font-weight:900; font-size:154px; line-height:1.08; letter-spacing:.005em; text-shadow:0 8px 0 rgba(0,0,0,.3), 0 16px 50px rgba(0,0,0,.6); }
  .h em { font-style:normal; color:#ffd23f; }
  .sub { margin-top:34px; font-size:58px; line-height:1.36; font-weight:700; color:#f6efe2; text-shadow:0 3px 14px rgba(0,0,0,.7); }
  .sub b { color:#ffd27a; }
  .chips { position:absolute; left:86px; bottom:70px; display:flex; gap:18px; }
  .chips span { font-size:36px; font-weight:700; padding:12px 28px; border-radius:12px; background:rgba(8,7,6,.62); border:2px solid rgba(255,255,255,.28); color:#fff; }
  .chips span.o { background:${ORANGE}; border-color:${ORANGE}; color:#0b0a09; font-weight:900; }
  .right { position:absolute; right:76px; bottom:64px; text-align:right; font-size:30px; color:rgba(243,239,230,.82); line-height:1.5; }
  .right b { font-size:34px; letter-spacing:.14em; color:#fff; }
`;
add(OUT.bili, "cover.png", 1920, 1080, doc(biliCss, `
  <div class="card">
    <div class="bg"><img src="${P(13106809)}"></div>
    <div class="veil"></div>
    <div class="in">
      <div class="tag">健身新手 · 保姆级</div>
      <div class="h">第一次进健身房<br><em>别乱练！</em></div>
      <div class="sub">先搞懂这 <b>3 台器械</b> + 能转着看的 <b>3D 肌肉图谱</b></div>
    </div>
    <div class="chips"><span class="o">免费</span><span>不用注册</span><span>手机可开</span><span>40 台器械 · 120 个动作</span></div>
    <div class="right"><b>EXERCISE · 健身知识库</b><br>先读懂身体，再动。</div>
  </div>`));

/* ============================================================
 * 7) 微博方图 1080×1080（4 张，品牌深色 + 大字）
 * ============================================================ */
const wbCss = `
  html, body { width:1080px; height:1080px; }
  body { font-family:${HEI}; color:${CREAM}; }
  .card { position:relative; width:1080px; height:1080px; overflow:hidden;
    background: radial-gradient(620px 420px at 92% 4%, rgba(255,90,31,.20), transparent 70%), #0b0a09; }
  .grid { position:absolute; inset:0; background-image:linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px); background-size:60px 60px; }
  .brand { position:absolute; left:56px; top:46px; display:flex; gap:10px; align-items:center; font-size:24px; font-weight:800; letter-spacing:.16em; font-family:${SANS}; }
  .brand i { width:18px; height:18px; background:${ORANGE}; display:block; }
  .brand span.cn { font-family:${HEI}; font-weight:400; color:#a89f92; letter-spacing:.04em; font-size:21px; }
  .no { position:absolute; right:56px; top:48px; font-family:${SANS}; font-size:22px; color:#8d8578; letter-spacing:.1em; }
  .h { position:absolute; left:56px; right:56px; top:140px; font-weight:900; font-size:82px; line-height:1.14; letter-spacing:.01em; z-index:3; }
  .h em { font-style:normal; color:${ORANGE}; }
  .h .y { color:#ffd23f; }
  .s { position:absolute; left:56px; right:56px; font-size:36px; line-height:1.5; color:#cfc6b7; z-index:3; }
  .s b { color:#fff; }
  .shot { position:absolute; border-radius:16px; overflow:hidden; border:1px solid #3b352e; background:#12100e; box-shadow:0 26px 60px rgba(0,0,0,.55); }
  .shot img { display:block; width:100%; height:auto; }
  .row { display:flex; gap:20px; align-items:flex-start; padding:24px 0; border-top:1px solid #2c2723; }
  .row .n { font-family:${SANS}; font-weight:900; font-style:italic; font-size:44px; color:#ffb26b; min-width:64px; line-height:1.1; }
  .row .tt { font-size:40px; font-weight:800; }
  .row .dd { margin-top:8px; font-size:29px; line-height:1.45; color:#bfb6a8; }
  .row .dd b { color:#ffd27a; font-weight:700; }
  .foot { position:absolute; left:56px; right:56px; bottom:42px; display:flex; justify-content:space-between; align-items:center; font-size:25px; color:#8d8578; font-family:${SANS}; letter-spacing:.04em; z-index:4; }
  .foot b { color:${CREAM}; font-family:${HEI}; letter-spacing:.02em; }
  .glow { position:absolute; width:420px; height:80px; background:rgba(255,90,31,.35); filter:blur(60px); border-radius:50%; }
`;

add(OUT.weibo, "card-1.png", 1080, 1080, doc(wbCss, `
  <div class="card">
    <div class="grid"></div>
    <div class="brand"><i></i>EXERCISE <span class="cn">健身知识库</span></div>
    <div class="no">01 / 04</div>
    <div class="h">先读懂身体，<br><em>再动。</em></div>
    <div class="s" style="top:440px; font-size:34px"><b>60 块肌肉</b>能转着看 3D 位置，点开有起止点、神经支配和关联动作。</div>
    <div class="shot" style="left:56px; top:560px; width:620px; transform:rotate(-1.2deg)"><img src="${uri("public/press/screenshots/06-muscles-1440.png")}"></div>
    <div class="glow" style="right:40px; bottom:30px"></div>
    <div class="foot"><span><b>免费 · 不用注册</b> · 手机可开</span><span>www.exercise-journal.com</span></div>
  </div>`));

add(OUT.weibo, "card-2.png", 1080, 1080, doc(wbCss, `
  <div class="card">
    <div class="grid"></div>
    <div class="brand"><i></i>EXERCISE <span class="cn">健身知识库</span></div>
    <div class="no">02 / 04</div>
    <div class="h" style="font-size:84px">第一次进健身房<br>先搞懂 <em>3 台器械</em></div>
    <div style="position:absolute; left:56px; right:56px; top:400px; z-index:3">
      <div class="row"><div class="n">01</div><div><div class="tt">高位下拉器 <span style="font-size:28px;color:#a89f92;font-weight:400">背阔肌 + 肱二头肌</span></div><div class="dd">腿垫压稳大腿，握距略宽于肩；<b>先沉肩再下拉</b>，别拉到脖子后面。</div></div></div>
      <div class="row"><div class="n">02</div><div><div class="tt">腿举机 <span style="font-size:28px;color:#a89f92;font-weight:400">股四头肌 + 臀大肌</span></div><div class="dd">双脚与肩同宽踩踏板中部；<b>膝盖别锁死</b>，下放别让腰离开靠背。</div></div></div>
      <div class="row"><div class="n">03</div><div><div class="tt">腿弯举机 <span style="font-size:28px;color:#a89f92;font-weight:400">大腿后侧</span></div><div class="dd">膝盖对准转轴；<b>下放控制 2 秒以上</b>，腰部别塌成反弓。</div></div></div>
    </div>
    <div class="foot"><span>截图来自站内「健身器械」页 · 每台都有调节步骤 / 安全注意 / 可替代器械</span></div>
  </div>`));

add(OUT.weibo, "card-3.png", 1080, 1080, doc(wbCss, `
  <div class="card">
    <div class="grid"></div>
    <div class="brand"><i></i>EXERCISE <span class="cn">健身知识库</span></div>
    <div class="no">03 / 04</div>
    <div class="h" style="font-size:80px">别的器械呢？<br><em>40 台</em>都写清楚了</div>
    <div class="s" style="top:376px; font-size:32px">调节步骤 · 目标肌群 · 安全注意 · 可替代器械<br>动作要点统一标「编辑内容」，不假装来自场馆手册。</div>
    <div class="shot" style="left:56px; top:536px; width:700px; transform:rotate(1deg)"><img src="${SH("equipment-lat")}"></div>
    <div class="glow" style="right:30px; bottom:40px"></div>
    <div class="foot"><span><b>40 台器械 · 120 个动作</b></span><span>www.exercise-journal.com</span></div>
  </div>`));

add(OUT.weibo, "card-4.png", 1080, 1080, doc(wbCss, `
  <div class="card">
    <div class="grid"></div>
    <div class="brand"><i></i>EXERCISE <span class="cn">健身知识库</span></div>
    <div class="no">04 / 04</div>
    <div class="h" style="font-size:80px">记一笔：<br><em>不用注册。</em></div>
    <div class="s" style="top:372px; font-size:32px">重量 × 次数 × 组数，总容量自动算；<br>数据存本机，<b>随时导出 JSON</b>；登录只是换设备同步的可选项。</div>
    <div class="shot" style="left:56px; top:544px; width:660px; transform:rotate(-1deg)"><img src="${uri("public/about/progress.png")}"></div>
    <div class="foot"><span><b>还有饮食库 + 200 条食物 + 20 组餐食</b></span><span>www.exercise-journal.com</span></div>
  </div>`));

/* ============================================================
 * 8) 知乎浅色图文卡 1600×900（3 张）
 * ============================================================ */
const zhCss = `
  html, body { width:1600px; height:900px; }
  body { font-family:${HEI}; color:#1c1917; }
  .card { position:relative; width:1600px; height:900px; overflow:hidden; background:#f7f4ef; }
  .rule { position:absolute; inset:0; background-image:linear-gradient(rgba(28,25,23,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(28,25,23,.045) 1px, transparent 1px); background-size:80px 80px; }
  .brand { position:absolute; left:72px; top:54px; display:flex; align-items:center; gap:12px; font-size:24px; font-weight:800; letter-spacing:.14em; font-family:${SANS}; }
  .brand i { width:18px; height:18px; background:#d8460f; display:block; }
  .brand span.cn { font-family:${HEI}; font-weight:400; color:#7c756b; letter-spacing:.04em; font-size:21px; }
  .no { position:absolute; right:72px; top:58px; font-family:${SANS}; font-size:21px; color:#9a9388; letter-spacing:.08em; }
  .k { position:absolute; left:72px; top:136px; font-size:24px; letter-spacing:.2em; color:#d8460f; font-weight:800; }
  .h { position:absolute; left:72px; right:72px; top:184px; font-weight:900; font-size:76px; line-height:1.14; letter-spacing:.005em; }
  .h em { font-style:normal; color:#d8460f; }
  .s { position:absolute; left:72px; right:72px; font-size:31px; line-height:1.5; color:#4a443c; }
  .s b { color:#1c1917; }
  .shot { position:absolute; border-radius:14px; overflow:hidden; border:1px solid #d9d2c6; background:#fff; box-shadow:0 22px 50px rgba(60,45,25,.16); }
  .shot img { display:block; width:100%; height:auto; }
  .foot { position:absolute; left:72px; right:72px; bottom:40px; display:flex; justify-content:space-between; font-size:23px; color:#8a8378; font-family:${SANS}; letter-spacing:.02em; }
  .foot b { color:#1c1917; font-family:${HEI}; }
  .step { display:flex; gap:22px; align-items:flex-start; padding:22px 0; border-top:1px solid #ddd6ca; }
  .step .n { font-family:${SANS}; font-weight:900; font-style:italic; font-size:44px; color:#d8460f; min-width:66px; line-height:1; }
  .step .tt { font-size:40px; font-weight:800; }
  .step .dd { margin-top:8px; font-size:28px; line-height:1.46; color:#575047; }
  .step .dd b { color:#1c1917; }
  .arrow { color:#c8bfb0; font-size:34px; line-height:1; padding-top:26px; }
  .box { width:calc(50% - 12px); background:#fff; border:1px solid #e2dbce; border-radius:16px; padding:24px 28px; box-shadow:0 10px 26px rgba(60,45,25,.06); }
  .bh { display:flex; gap:14px; align-items:baseline; font-size:36px; font-weight:800; }
  .bn { font-family:${SANS}; font-style:italic; font-weight:900; color:#d8460f; font-size:40px; }
  .bd { margin-top:10px; font-size:27px; line-height:1.48; color:#575047; }
  .bd b { color:#1c1917; }
`;
add(OUT.zhihu, "fig-1.png", 1600, 900, doc(zhCss, `
  <div class="card">
    <div class="rule"></div>
    <div class="brand"><i></i>EXERCISE <span class="cn">健身知识库</span></div>
    <div class="no">图 1 / 3</div>
    <div class="k">先查后练 · 一个新手的顺序</div>
    <div class="h">先读懂身体，<em>再动。</em></div>
    <div style="position:absolute; left:72px; right:72px; top:318px; display:flex; flex-wrap:wrap; gap:24px">
      <div class="box"><div class="bh"><span class="bn">01</span><span>查 · 今天练哪</span></div><div class="bd">肌肉想练哪块、器械怎么调、动作要点和常见错误 → <b>3D 肌肉图谱（60 块）+ 40 台器械 + 120 个动作</b></div></div>
      <div class="box"><div class="bh"><span class="bn">02</span><span>练 · 心里有数</span></div><div class="bd">知道目标肌群和动作轨迹再上器械；不确定就问现场教练 —— <b>免费不等于专业指导</b></div></div>
      <div class="box"><div class="bh"><span class="bn">03</span><span>记 · 练完就记</span></div><div class="bd">重量 × 次数 × 组数，总容量自动算；<b>不用注册</b>，数据存本机，随时导出</div></div>
      <div class="box"><div class="bh"><span class="bn">04</span><span>看 · 下周有没有涨</span></div><div class="bd">按动作看历史、本周回顾、纪录墙、12 周频率 —— <b>全是自己记的，不是估算</b></div></div>
    </div>
    <div class="foot"><span><b>EXERCISE · 健身知识库</b> ｜ 免费 · 不用注册 · 非医疗建议</span><span>www.exercise-journal.com</span></div>
  </div>`));

add(OUT.zhihu, "fig-2.png", 1600, 900, doc(zhCss, `
  <div class="card">
    <div class="rule"></div>
    <div class="brand"><i></i>EXERCISE <span class="cn">健身知识库</span></div>
    <div class="no">图 2 / 3</div>
    <div class="k">查得到的出处</div>
    <div class="h" style="font-size:70px">60 块肌肉能转着看，<br><em>40 台器械</em>按步骤调。</div>
    <div class="shot" style="left:72px; top:376px; width:700px; transform:rotate(-.8deg)"><img src="${uri("public/press/screenshots/06-muscles-1440.png")}"></div>
    <div class="shot" style="right:72px; top:372px; width:700px; transform:rotate(.9deg); border-color:#2a2621; background:#0b0a09"><img src="${SH("equipment-lat")}"></div>
    <div class="foot"><span><b>解剖字段：</b>Gray's Anatomy 第 42 版（已校对；未校对标「待校对」） ｜ <b>器械/动作：</b>编辑整理，非场馆手册原文</span><span>www.exercise-journal.com</span></div>
  </div>`));

add(OUT.zhihu, "fig-3.png", 1600, 900, doc(zhCss, `
  <div class="card">
    <div class="rule"></div>
    <div class="brand"><i></i>EXERCISE <span class="cn">健身知识库</span></div>
    <div class="no">图 3 / 3</div>
    <div class="k">记下来的数字，都是你自己的</div>
    <div class="h" style="font-size:72px">记一笔：<em>不用注册</em>，<br>数据本机存、随时导出。</div>
    <div class="shot" style="left:72px; top:400px; width:760px; transform:rotate(-.8deg)"><img src="${uri("public/about/progress.png")}"></div>
    <div style="position:absolute; right:72px; top:394px; width:600px">
      <div class="s" style="position:static; font-size:28px">重量 × 次数 × 组数，总容量自动算，不用手算；</div>
      <div class="s" style="position:static; font-size:28px; margin-top:16px">按动作看历史、本周对比上周、纪录墙、最近 12 周训练频率；</div>
      <div class="s" style="position:static; font-size:28px; margin-top:16px">登录是换设备同步的<b>可选项</b>，不是门槛；<b>随时导出 JSON</b>。</div>
      <div style="margin-top:22px; display:flex; gap:12px; flex-wrap:wrap">
        <span style="border:1px solid #d9d2c6; border-radius:999px; padding:9px 18px; font-size:23px; background:#fff">免注册本机模式</span>
        <span style="border:1px solid #d9d2c6; border-radius:999px; padding:9px 18px; font-size:23px; background:#fff">导出 JSON</span>
        <span style="border:1px solid #d9d2c6; border-radius:999px; padding:9px 18px; font-size:23px; background:#fff">登录可选同步</span>
      </div>
    </div>
    <div class="foot"><span><b>EXERCISE · 健身知识库</b> ｜ 440 条知识条目 ｜ 免费 · 非医疗建议</span><span>www.exercise-journal.com</span></div>
  </div>`));

/* ============================================================
 * render
 * ============================================================ */
const browser = await chromium.launch({ channel: CHANNEL, headless: true });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const c of cards) {
    await page.setViewportSize({ width: c.w, height: c.h });
    await page.setContent(c.html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(140);
    await page.screenshot({ path: path.join(c.out, c.file), clip: { x: 0, y: 0, width: c.w, height: c.h } });
    console.log("ok", c.out, c.file);
  }
} finally {
  await browser.close();
}
