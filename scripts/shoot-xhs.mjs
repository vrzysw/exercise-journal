/**
 * 小红书配图（M16-2）：3 篇笔记 × 5 张 1080×1440（3:4）图文卡片。
 *
 * 和 shoot-about / shoot-press 一样，配图是可重跑的脚本，不是手工图：
 *   - 纯排版卡片（封面 / 器械卡 / 解剖卡 / 动作卡 / 容量卡 / 收尾页）
 *   - 「站内真实页面」卡把 build 后的真实截图（public/about/*.png）按比例嵌进去
 *   - 所有数字与文字取自站内数据（docs/41 有逐条对应）
 *
 * 用法：node scripts/shoot-xhs.mjs  （不需要起 server；截图从 public/about 读）
 * 输出：public/press/xhs/xhs-{01,02,03}-{1..5}-*.png + 账号头像 avatar-1000.png（M16-3 准备）
 * 文案与选题表见 docs/41-xiaohongshu.md。
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import QRCode from "qrcode";

const OUT = "public/press/xhs";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";
const W = 1080;
const H = 1440;
const SITE = "https://www.exercise-journal.com";
/** 小红书图片里的二维码（2026-12-17 域名生效后补，M16-5）：收尾页右下角，扫码带 UTM 归因。
 *  若平台提示"导流/二维码"风险，用 `XHS_NO_QR=1 npm run shots:xhs` 重拍无码版。 */
const NO_QR = process.env.XHS_NO_QR === "1";

mkdirSync(OUT, { recursive: true });

const qrFor = async (landing, campaign) => {
  if (NO_QR) return "";
  return QRCode.toDataURL(
    `${SITE}${landing}?utm_source=xiaohongshu&utm_medium=qr&utm_campaign=${campaign}`,
    { errorCorrectionLevel: "M", margin: 3, width: 480, color: { dark: "#000000", light: "#ffffff" } },
  );
};
const QR = {
  "xhs-01": await qrFor("/equipment", "xhs-01"),
  "xhs-02": await qrFor("/muscles/pectoralis-major", "xhs-02"),
  "xhs-03": await qrFor("/journal/new", "xhs-03"),
};

const b64 = (file) => `data:image/png;base64,${readFileSync(file).toString("base64")}`;
const SHOTS = {
  muscles: b64("public/about/muscles.png"),
  journal: b64("public/about/journal.png"),
  progress: b64("public/about/progress.png"),
};

const BASE_CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; }
  body {
    font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .mono { font-family: Consolas, "SF Mono", Menlo, "Cascadia Mono", monospace; }
  .card {
    position: relative; width: ${W}px; height: ${H}px;
    padding: 60px 72px 52px; display: flex; flex-direction: column; overflow: hidden;
  }
  .dark { background: #0b0b0c; color: #f2f2f3; --accent: #ff5a1f; --accent-ink: #0b0b0c; --muted: #a8a096; --line: rgba(255,255,255,.14); --surface: #141416; }
  .light { background: #fafaf8; color: #18181a; --accent: #b33a0c; --accent-ink: #ffffff; --muted: #6b6a66; --line: #dcd8d0; --surface: #ffffff; }
  .grid {
    position: absolute; inset: 0; pointer-events: none;
    background-image: linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
    background-size: 72px 72px;
    -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 55%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 0%, #000 55%, transparent 100%);
  }
  .dark .grid { --grid-line: rgba(255,255,255,.055); }
  .light .grid { --grid-line: rgba(24,24,26,.05); }
  .glow { position: absolute; right: -140px; top: -180px; width: 760px; height: 620px; border-radius: 50%;
    background: radial-gradient(closest-side, rgba(255,90,31,.26), rgba(255,90,31,0)); pointer-events: none; }
  .ghost { position: absolute; left: 28px; top: 720px; font-weight: 900; font-size: 205px; letter-spacing: -.04em; line-height: 1;
    color: transparent; -webkit-text-stroke: 1.5px rgba(255,255,255,.075); pointer-events: none; user-select: none; white-space: nowrap; }
  .head { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; gap: 24px; }
  .wordmark { display: flex; align-items: center; gap: 14px; font-weight: 800; font-size: 31px; letter-spacing: .14em; }
  .wordmark i { display: block; width: 17px; height: 17px; background: var(--accent); }
  .headtag { font-size: 24px; letter-spacing: .12em; color: var(--muted); text-transform: uppercase; }
  .foot { position: relative; z-index: 2; margin-top: auto; padding-top: 22px; border-top: 1px solid var(--line);
    display: flex; flex-direction: column; gap: 6px; font-size: 22px; color: var(--muted); letter-spacing: .02em; }
  .foot .url { font-size: 25px; color: var(--accent); font-weight: 700; letter-spacing: .01em; }
  .kicker { position: relative; z-index: 2; display: inline-flex; align-items: center; gap: 12px; margin-top: 56px;
    font-size: 27px; letter-spacing: .16em; color: var(--muted); text-transform: uppercase; }
  .kicker b { color: var(--accent); font-weight: 700; }
  h1 { position: relative; z-index: 2; margin-top: 30px; font-size: 108px; font-weight: 900; letter-spacing: -.03em; line-height: 1.06; }
  h1 .dot { color: var(--accent); }
  .sub { position: relative; z-index: 2; margin-top: 26px; font-size: 36px; line-height: 1.62; color: var(--muted); max-width: 900px; }
  .sub b { color: var(--body, #f2f2f3); font-weight: 700; }
  .light .sub b { color: #18181a; }
  .h2 { position: relative; z-index: 2; margin-top: 44px; font-size: 74px; font-weight: 900; letter-spacing: -.025em; line-height: 1.12; }
  .h2 .dot { color: var(--accent); }
  .lead { position: relative; z-index: 2; margin-top: 18px; font-size: 32px; line-height: 1.6; color: var(--muted); }
  .card-body { position: relative; z-index: 2; margin-top: 28px; display: flex; flex-direction: column; gap: 18px; }
  .panel { background: var(--surface); border: 1px solid var(--line); padding: 28px 34px; }
  .label { font-size: 24px; letter-spacing: .18em; color: var(--accent); font-weight: 700; margin-bottom: 14px; }
  .chips { display: flex; flex-wrap: wrap; gap: 12px; }
  .chip { font-size: 34px; font-weight: 700; padding: 8px 20px; border: 1px solid var(--line); background: var(--surface); }
  .chip small { font-size: 22px; color: var(--muted); font-weight: 400; margin-left: 8px; }
  ol.steps { list-style: none; display: flex; flex-direction: column; gap: 14px; }
  ol.steps li { display: flex; gap: 16px; font-size: 31px; line-height: 1.5; }
  ol.steps li b { color: var(--accent); font-family: Consolas, monospace; font-size: 28px; min-width: 40px; padding-top: 5px; }
  ul.dont { list-style: none; display: flex; flex-direction: column; gap: 12px; }
  ul.dont li { display: flex; gap: 14px; font-size: 29px; line-height: 1.5; }
  ul.dont li::before { content: "×"; color: var(--accent); font-weight: 900; font-size: 30px; line-height: 1.4; }
  .num { font-size: 96px; font-weight: 900; letter-spacing: -.04em; line-height: 1; }
  .num small { font-size: 34px; font-weight: 700; color: var(--muted); letter-spacing: 0; margin-left: 8px; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 24px; }
  .row .k { font-size: 26px; color: var(--muted); letter-spacing: .06em; }
  .row .v { font-size: 32px; font-weight: 700; }
  .divider { height: 1px; background: var(--line); margin: 6px 0; }
  .muted { color: var(--muted); }
  .small { font-size: 25px; line-height: 1.6; color: var(--muted); }
  .tag-accent { display: inline-block; font-size: 24px; font-weight: 700; letter-spacing: .1em; padding: 6px 14px; background: var(--accent); color: var(--accent-ink); }
  .pageimg { position: relative; z-index: 2; margin-top: 26px; margin-left: -36px; }
  .pageimg img { display: block; width: 1008px; height: 630px; object-fit: cover; object-position: top center; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); box-shadow: 0 24px 60px rgba(0,0,0,.18); }
  .light .pageimg img { box-shadow: 0 24px 60px rgba(24,24,24,.14); }
  .caption { position: relative; z-index: 2; margin-top: 18px; font-size: 25px; line-height: 1.55; color: var(--muted); }
  .quote { position: relative; z-index: 2; margin-top: 40px; font-size: 44px; font-weight: 800; line-height: 1.4; letter-spacing: -.01em; }
  .quote .dot { color: var(--accent); }
  .cta { position: relative; z-index: 2; margin-top: 36px; display: inline-flex; align-items: center; gap: 18px; align-self: flex-start;
    padding: 22px 34px; background: var(--accent); color: var(--accent-ink); font-size: 34px; font-weight: 800; }
  .cta span { font-family: Consolas, monospace; font-weight: 700; }
  .list3 { position: relative; z-index: 2; margin-top: 40px; display: flex; flex-direction: column; gap: 20px; }
  .list3 .item { display: flex; gap: 22px; align-items: flex-start; }
  .list3 .n { font-family: Consolas, monospace; font-size: 27px; color: var(--accent); font-weight: 700; padding-top: 8px; min-width: 44px; }
  .list3 .t { font-size: 32px; line-height: 1.55; }
  .list3 .t b { font-weight: 800; }
  .bigline { position: relative; z-index: 2; margin-top: 18px; font-size: 46px; font-weight: 900; letter-spacing: -.01em; }
  .formula { position: relative; z-index: 2; margin-top: 24px; padding: 30px 34px; background: var(--surface); border: 1px solid var(--line); }
  .formula .expr { font-size: 36px; font-weight: 800; line-height: 1.5; }
  .formula .res { font-size: 66px; font-weight: 900; letter-spacing: -.02em; color: var(--accent); margin-top: 10px; }
  .barrow { position: relative; z-index: 2; display: flex; align-items: center; gap: 18px; margin-top: 16px; font-size: 28px; }
  .barrow .cap { width: 250px; color: var(--muted); font-family: Consolas, monospace; font-size: 25px; white-space: nowrap; }
  .barrow .track { flex: 1; height: 22px; background: var(--surface); border: 1px solid var(--line); position: relative; }
  .barrow .fill { position: absolute; left: 0; top: 0; bottom: 0; background: var(--accent); }
  .barrow .val { width: 168px; text-align: right; font-weight: 800; }
`;

const html = (theme, inner, { ghost } = {}) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${BASE_CSS}</style></head>
<body><div class="card ${theme}">
  <div class="grid"></div>
  ${theme === "dark" ? '<div class="glow"></div>' : ""}
  ${ghost ? `<div class="ghost" aria-hidden="true">${ghost}</div>` : ""}
  ${inner}
</div></body></html>`;

const head = (tag) => `<div class="head"><div class="wordmark"><i></i>EXERCISE</div><div class="headtag mono">${tag}</div></div>`;
const foot = (url, note = "非医疗建议 · 健身知识学习与训练参考", style = "") =>
  `<div class="foot"${style ? ` style="${style}"` : ""}><span class="url mono">${url}</span><span>${note}</span></div>`;
const darkHead = (tag) => head(tag);
const lightHead = (tag) => head(tag);

/** 器械卡（浅色）：标题 + 目标肌群 + 上机 3 步 + 先别做 */
function equipmentCard({ tag, title, en, slug, muscles, setup, safety, idx }) {
  return html(
    "light",
    `${lightHead(tag)}
    <div class="kicker">${idx} / 器械卡 · <b>先查后练</b></div>
    <div class="h2">${title}<span class="dot">。</span></div>
    <div class="lead mono" style="letter-spacing:.06em">${en} · /equipment/${slug}</div>
    <div class="card-body">
      <div class="panel">
        <div class="label mono">练哪 / TARGET</div>
        <div class="chips">${muscles.map((m) => `<span class="chip">${m}</span>`).join("")}</div>
      </div>
      <div class="panel">
        <div class="label mono">上机 3 步 / SETUP</div>
        <ol class="steps">${setup.map((s, i) => `<li><b>0${i + 1}</b><span>${s}</span></li>`).join("")}</ol>
      </div>
      <div class="panel" style="border-left:4px solid var(--accent)">
        <div class="label mono">先别做 / SAFETY</div>
        <ul class="dont">${safety.map((s) => `<li><span>${s}</span></li>`).join("")}</ul>
      </div>
    </div>
    <div class="small" style="margin-top:20px">以上字段取自站内器械页；打开详情可核对全部条目与难度标识。</div>
    ${foot("www.exercise-journal.com/equipment/" + slug)}`,
    { ghost: "EQUIP" }
  );
}

/** 嵌入真实页面截图的卡（浅色） */
function pageCard({ tag, kicker, title, img, caption, chips, url }) {
  return html(
    "light",
    `${lightHead(tag)}
    <div class="kicker">${kicker}</div>
    <div class="h2" style="margin-top:20px; font-size:60px">${title}<span class="dot">。</span></div>
    <div class="pageimg"><img src="${img}" alt=""></div>
    <div class="caption">${caption}</div>
    ${chips?.length ? `<div style="position:relative;z-index:2;margin-top:20px;display:flex;gap:12px;flex-wrap:wrap">${chips.map((c) => `<span class="chip" style="font-size:26px;padding:8px 18px">${c}</span>`).join("")}</div>` : ""}
    ${foot(url)}`,
    { ghost: "PAGE" }
  );
}

/** 收尾页（深色）：右下角带二维码（M16-5，XHS_NO_QR=1 可关） */
function endCard({ tag, kicker, title, items, quote, cta, url, campaign }) {
  const qr = campaign ? QR[campaign] : "";
  const footHtml = qr
    ? `<div class="foot qrfoot" style="flex-direction:row;align-items:flex-end;justify-content:space-between;gap:20px">
        <div style="display:flex;flex-direction:column;gap:6px;min-width:0">
          <span class="url mono" style="font-size:23px">${url}</span>
          <span>非医疗建议 · 不卖课 · 不编数据</span>
        </div>
        <div style="display:flex;align-items:center;gap:14px;flex:none">
          <div style="font-size:20px;line-height:1.4;text-align:right;color:var(--muted);letter-spacing:.08em">扫码<br>打开</div>
          <img src="${qr}" alt="扫码打开 EXERCISE" style="width:196px;height:196px;display:block;border-radius:12px;background:#fff" />
        </div>
      </div>`
    : foot(url, "非医疗建议 · 不卖课 · 不编数据");
  return html(
    "dark",
    `${darkHead(tag)}
    <div class="kicker">${kicker}</div>
    <div class="h2" style="margin-top:24px; font-size:62px">${title}<span class="dot">。</span></div>
    <div class="list3">${items
      .map((it, i) => `<div class="item"><div class="n mono">0${i + 1}</div><div class="t">${it}</div></div>`)
      .join("")}</div>
    ${quote ? `<div class="quote" style="margin-top:38px">${quote}<span class="dot">。</span></div>` : ""}
    <div class="cta"><span>→</span>${cta}</div>
    ${footHtml}`,
    { ghost: "EXERCISE" }
  );
}

function coverCard({ tag, kicker, titleLines, sub, url, badge, extra }) {
  return html(
    "dark",
    `${darkHead(tag)}
    <div class="kicker">${kicker}</div>
    <h1>${titleLines.join("<br>")}<span class="dot">。</span></h1>
    <div class="sub">${sub}</div>
    ${badge ? `<div style="position:relative;z-index:2;margin-top:44px"><span class="tag-accent">${badge}</span></div>` : ""}
    ${extra ? `<div style="position:relative;z-index:2;margin-top:auto;padding-bottom:40px;display:flex;flex-direction:column">${extra}</div>` : ""}
    ${foot(url, undefined, extra ? "margin-top:0" : "")}`,
    { ghost: "EXERCISE" }
  );
}

const cards = [];

// ───────── 第 1 篇：第一次进健身房，先认这 3 台器械 ─────────
cards.push({
  file: "xhs-01-1-cover.png",
  html: coverCard({
    tag: "01 / 器械篇",
    kicker: "先查后练 · 新手器械课 <b>01</b>",
    titleLines: ["第一次进健身房", "先认这 3 台器械"],
    sub: "<b>高位下拉器 · 腿举机 · 腿弯举机</b><br>每台练哪、怎么调、先别做什么——一张卡说清。",
    url: "www.exercise-journal.com/equipment",
    badge: "40 台器械 · 每台有调节步骤与安全注意",
    extra: `<div style="display:flex;flex-direction:column">
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">01</span><span style="font-size:34px;font-weight:800;flex:1">高位下拉器</span><span style="font-size:25px;color:var(--muted)">背阔肌 · 肱二头肌</span></div>
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">02</span><span style="font-size:34px;font-weight:800;flex:1">腿举机</span><span style="font-size:25px;color:var(--muted)">股四头肌 · 臀大肌</span></div>
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">03</span><span style="font-size:34px;font-weight:800;flex:1">腿弯举机</span><span style="font-size:25px;color:var(--muted)">股二头肌 · 半腱肌 · 半膜肌</span></div>
    </div>`,
  }),
});
cards.push({
  file: "xhs-01-2-lat-pulldown.png",
  html: equipmentCard({
    tag: "01 / 器械篇",
    idx: "01",
    title: "高位下拉器",
    en: "Lat Pulldown",
    slug: "lat-pulldown",
    muscles: ["背阔肌", "肱二头肌"],
    setup: ["调整腿垫高度，让大腿被稳稳压住", "握距略宽于肩，正握，手腕保持中立", "起始时手臂伸直但肩胛不上提"],
    safety: ["不要拉到颈后：肩关节外旋位下拉容易损伤", "身体后仰不超过 15°，避免用腰发力"],
  }),
});
cards.push({
  file: "xhs-01-3-leg-press.png",
  html: equipmentCard({
    tag: "01 / 器械篇",
    idx: "02",
    title: "腿举机",
    en: "Leg Press",
    slug: "leg-press",
    muscles: ["股四头肌", "臀大肌"],
    setup: ["座椅靠背调到手柄能轻松够到的位置", "双脚与肩同宽踩在踏板中部，脚尖略外展", "确认安全限位卡杆在起始位"],
    safety: ["膝盖不要锁死：锁死承重全压在关节上", "下放过深会让骨盆后倾、腰椎离开靠背", "回放时始终握住安全手柄"],
  }),
});
cards.push({
  file: "xhs-01-4-leg-curl.png",
  html: equipmentCard({
    tag: "01 / 器械篇",
    idx: "03",
    title: "腿弯举机",
    en: "Leg Curl Machine",
    slug: "leg-curl-machine",
    muscles: ["股二头肌", "半腱肌", "半膜肌"],
    setup: ["俯卧或坐姿版本都要让膝关节对准转轴", "踝垫压在小腿跟上方，不要压在跟腱上", "髋部贴紧垫面，避免抬臀借力"],
    safety: ["腘绳肌拉伤多发生在下放太快，离心段控制 2 秒以上", "腰部不要塌成反弓，腹部收紧"],
  }),
});
cards.push({
  file: "xhs-01-5-end.png",
  html: endCard({
    tag: "01 / 器械篇",
    kicker: "为什么敢把「练哪」写这么细？",
    title: "不靠猜，也不装权威",
    items: [
      "每台器械都有<b>调节步骤与安全注意</b>；22 台标出目标肌群，其余如实标「通用载荷」，不硬塞。",
      "器械与动作要领统一标「<b>编辑内容</b>」角标，不假装来自场馆手册。",
      "站内 <b>40 台器械、120 个动作</b>，按目标肌群、阻力类型和动作模式都能反查。",
    ],
    quote: "先查清楚，再上器械",
    cta: "完整 40 台器械",
    url: "www.exercise-journal.com/equipment",
    campaign: "xhs-01",
  }),
});

// ───────── 第 2 篇：胸大肌，卧推之前先看懂它 ─────────
cards.push({
  file: "xhs-02-1-cover.png",
  html: coverCard({
    tag: "02 / 肌肉篇",
    kicker: "先查后练 · 肌肉课 <b>02</b>",
    titleLines: ["卧推之前", "先看懂胸大肌"],
    sub: "<b>起止点 · 神经支配 · 关联动作</b><br>60 块肌肉都能在 3D 图谱里转着看位置。",
    url: "www.exercise-journal.com/muscles/pectoralis-major",
    badge: "60 块肌肉 · 3D 定位 · 可旋转",
    extra: `<div style="display:flex;flex-direction:column">
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">01</span><span style="font-size:32px;font-weight:700;flex:1">3D 图谱：点哪块看哪块</span></div>
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">02</span><span style="font-size:32px;font-weight:700;flex:1">起止点 · 神经支配 · 功能</span></div>
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">03</span><span style="font-size:32px;font-weight:700;flex:1">反查关联动作：卧推 / 上斜 / 夹胸</span></div>
    </div>`,
  }),
});
cards.push({
  file: "xhs-02-2-page.png",
  html: pageCard({
    tag: "02 / 肌肉篇",
    kicker: "站内真实页面 · <b>不是设计稿</b>",
    title: "胸大肌详情页",
    img: SHOTS.muscles,
    caption: "3D 模型会高亮胸大肌，可旋转、缩放、点选其他肌肉；下面接起止点、神经支配与关联动作。",
    chips: ["可旋转 / 缩放 / 点选", "起止点 · 神经支配", "关联动作反查"],
    url: "www.exercise-journal.com/muscles/pectoralis-major",
  }),
});
cards.push({
  file: "xhs-02-3-anatomy.png",
  html: html(
    "light",
    `${lightHead("02 / 肌肉篇")}
    <div class="kicker">一张卡看懂 · <b>解剖字段</b></div>
    <div class="h2">胸大肌<span class="dot">。</span></div>
    <div class="lead mono" style="letter-spacing:.06em">Pectoralis Major · Musculus pectoralis major</div>
    <div class="card-body">
      <div class="panel">
        <div class="label mono">起点 / ORIGIN</div>
        <div style="font-size:31px;line-height:1.55">锁骨内侧半、胸骨前面及第 1–6 肋软骨、腹直肌鞘前层</div>
      </div>
      <div class="panel">
        <div class="label mono">止点 / INSERTION</div>
        <div style="font-size:31px;line-height:1.55">肱骨大结节嵴（结节间沟外侧唇）</div>
      </div>
      <div class="panel">
        <div class="label mono">神经支配 / INNERVATION</div>
        <div style="font-size:31px;line-height:1.55">胸内、外侧神经（C5–T1）</div>
      </div>
      <div class="panel">
        <div class="label mono">功能 / ACTIONS</div>
        <div style="font-size:30px;line-height:1.6">使肱骨内收与内旋；水平内收：把手臂从身体两侧拉回胸前；锁骨部可使肩关节屈曲，胸肋部可下拉肩胛带。</div>
      </div>
      <div class="small">解剖字段来源：Gray's Anatomy 第 42 版（站内标「解剖已校对」；未校对的字段会直接显示「待校对」，不猜值填充）。</div>
    </div>
    ${foot("www.exercise-journal.com/muscles/pectoralis-major")}`,
    { ghost: "ANATOMY" }
  ),
});
cards.push({
  file: "xhs-02-4-actions.png",
  html: html(
    "light",
    `${lightHead("02 / 肌肉篇")}
    <div class="kicker">都是练胸 · <b>三个动作一条线</b></div>
    <div class="h2" style="font-size:60px">胸大肌的 3 个关联动作<span class="dot">。</span></div>
    <div class="card-body">
      <div class="panel">
        <div class="row"><div style="font-size:36px;font-weight:900">杠铃卧推</div><span class="tag-accent">推 · 中级</span></div>
        <div class="row" style="margin-top:10px"><span class="k">主练</span><span class="v">胸大肌</span></div>
        <div class="row"><span class="k">协同</span><span class="v">肱三头肌 · 三角肌</span></div>
        <div style="margin-top:12px;font-size:27px;line-height:1.5">肩胛后缩下沉，眼睛位于杠铃正下方；下放至胸部轻触，前臂垂直地面。</div>
      </div>
      <div class="panel">
        <div class="row"><div style="font-size:36px;font-weight:900">上斜哑铃卧推</div><span class="tag-accent">推 · 初级</span></div>
        <div class="row" style="margin-top:10px"><span class="k">主练</span><span class="v">胸大肌 · 三角肌</span></div>
        <div class="row"><span class="k">协同</span><span class="v">肱三头肌</span></div>
        <div style="margin-top:12px;font-size:27px;line-height:1.5">靠背调到 30–45°，角度越大越偏肩；哑铃下放到胸上缘两侧，肘部约 45° 夹角。</div>
      </div>
      <div class="panel">
        <div class="row"><div style="font-size:36px;font-weight:900">龙门架夹胸</div><span class="tag-accent">推 · 初级</span></div>
        <div class="row" style="margin-top:10px"><span class="k">主练</span><span class="v">胸大肌</span></div>
        <div class="row"><span class="k">协同</span><span class="v">三角肌</span></div>
        <div style="margin-top:12px;font-size:27px;line-height:1.5">滑轮设在高于肩的位置；双臂画弧在胸前合拢，肘部保持微屈固定。</div>
      </div>
    </div>
    ${foot("www.exercise-journal.com/exercises")}`,
    { ghost: "ACTIONS" }
  ),
});
cards.push({
  file: "xhs-02-5-end.png",
  html: endCard({
    tag: "02 / 肌肉篇",
    kicker: "站内免费 · 不卖课 · 不编数据",
    title: "查得清 → 记得下 → 看得见",
    items: [
      "查：<b>60 块肌肉的 3D 图谱</b>，点开任意一块看起止点、神经支配、关联动作。",
      "记：查到哪个动作，就能直接去记一笔；<b>不用注册</b>。",
      "看：同一个动作的历史排在一起，涨没涨一眼看见。",
    ],
    quote: "先读懂身体，再动",
    cta: "去转一转 3D 图谱",
    url: "www.exercise-journal.com/muscles/pectoralis-major",
    campaign: "xhs-02",
  }),
});

// ───────── 第 3 篇：练完就忘？3 步记下今天这一笔 ─────────
cards.push({
  file: "xhs-03-1-cover.png",
  html: coverCard({
    tag: "03 / 训练日志",
    kicker: "先查后练 · 训练日志 <b>03</b>",
    titleLines: ["练完就忘？", "3 步记下这一笔"],
    sub: "<b>不用注册 · 打开就能记</b><br>重量 × 次数 × 组数，总容量自动算；下周打开看得见进步。",
    url: "www.exercise-journal.com/journal/new",
    badge: "0 登录门槛 · 数据存在本机 · 可导出",
    extra: `<div style="display:flex;flex-direction:column">
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">01</span><span style="font-size:32px;font-weight:700;flex:1">选动作、填重量和次数</span></div>
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">02</span><span style="font-size:32px;font-weight:700;flex:1">总容量自动算：3 × 8 × 60 = 1,440 kg</span></div>
      <div class="row" style="padding:18px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><span class="mono" style="font-size:24px;color:var(--accent);font-weight:700;width:56px">03</span><span style="font-size:32px;font-weight:700;flex:1">进度页看本周、纪录墙与 12 周频率</span></div>
    </div>`,
  }),
});
cards.push({
  file: "xhs-03-2-journal-page.png",
  html: pageCard({
    tag: "03 / 训练日志",
    kicker: "站内真实页面 · <b>记一笔</b>",
    title: "3 组 60 kg × 8 次",
    img: SHOTS.journal,
    caption: "选动作、填重量和次数，点「+ 复制上一组」两下就填好 3 组；总容量自动算出 1440 kg，不用手算。示例数据不计入统计。",
    chips: ["+ 复制上一组", "总容量自动算", "组间休息 90 秒", "不写库也能用"],
    url: "www.exercise-journal.com/journal/new",
  }),
});
cards.push({
  file: "xhs-03-3-volume.png",
  html: html(
    "light",
    `${lightHead("03 / 训练日志")}
    <div class="kicker">为什么记总容量 · <b>不是「今天练得很累」</b></div>
    <div class="h2" style="font-size:60px">总容量 = 次数 × 重量<span class="dot">。</span></div>
    <div class="lead">同一个动作、同样 3 组 × 8 次，重量从 50 kg 涨到 60 kg，训练量就涨了 20%。</div>
    <div class="formula">
      <div class="expr">3 组 × 8 次 × 60 kg</div>
      <div class="res">1,440 kg <span style="font-size:30px;color:var(--muted);font-weight:600">= 1.44 吨</span></div>
    </div>
    <div class="barrow"><span class="cap">50 kg × 8 × 3</span><div class="track"><div class="fill" style="width:83%"></div></div><span class="val">1.2 吨</span></div>
    <div class="barrow"><span class="cap">55 kg × 8 × 3</span><div class="track"><div class="fill" style="width:92%"></div></div><span class="val">1.32 吨</span></div>
    <div class="barrow"><span class="cap">60 kg × 8 × 3</span><div class="track"><div class="fill" style="width:100%"></div></div><span class="val">1.44 吨</span></div>
    <div style="position:relative;z-index:2;margin-top:26px" class="small">3 次合计 3.96 吨 ≈ <b style="color:var(--accent)">4.0 吨</b>（进度页口径，保留一位小数）。<br>演示记录：来自站内实际录入的 3 次深蹲；示例数据不进统计，也不是真实用户数据。</div>
    ${foot("www.exercise-journal.com/journal/progress")}`,
    { ghost: "VOLUME" }
  ),
});
cards.push({
  file: "xhs-03-4-progress-page.png",
  html: pageCard({
    tag: "03 / 训练日志",
    kicker: "站内真实页面 · <b>进度</b>",
    title: "本周 vs 上周，一眼看见",
    img: SHOTS.progress,
    caption: "按动作看进度、本周回顾、纪录墙、最近 12 周训练频率——全部来自你自己记的组次，不是估算。",
    chips: ["按动作看进度", "本周回顾", "纪录墙", "最近 12 周频率"],
    url: "www.exercise-journal.com/journal/progress",
  }),
});
cards.push({
  file: "xhs-03-5-end.png",
  html: endCard({
    tag: "03 / 训练日志",
    kicker: "不用注册，先把第一笔记下来",
    title: "数据是你自己的",
    items: [
      "打开就能记：<b>本机模式</b>，刷新还在；不弹登录墙。",
      "登录只是<b>换设备同步</b>的可选项，不是门槛。",
      "「/journal/data」可随时<b>导出 JSON</b>，想走随时走。",
    ],
    quote: "练完就记，下周就有得比",
    cta: "免注册记第一笔",
    url: "www.exercise-journal.com/journal/new",
    campaign: "xhs-03",
  }),
});

/** 账号头像（M16-3 准备，2026-12-16）：1000×1000，居中构图，圆形裁切安全区内。 */
const AVATAR = 1000;
const avatarHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${AVATAR}px; height: ${AVATAR}px; overflow: hidden; }
  body {
    background: #0b0b0c; color: #f2f2f3;
    font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
    position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 34px;
  }
  .grid {
    position: absolute; inset: 0;
    background-image: linear-gradient(to right, rgba(255,255,255,.055) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255,255,255,.055) 1px, transparent 1px);
    background-size: 72px 72px;
    -webkit-mask-image: radial-gradient(circle at center, #000 0%, #000 55%, transparent 100%);
    mask-image: radial-gradient(circle at center, #000 0%, #000 55%, transparent 100%);
  }
  .glow {
    position: absolute; right: -180px; top: -200px; width: 700px; height: 560px; border-radius: 50%;
    background: radial-gradient(closest-side, rgba(255,90,31,.28), rgba(255,90,31,0));
  }
  .row { position: relative; z-index: 2; display: flex; align-items: center; gap: 26px; }
  .sq { width: 44px; height: 44px; background: #ff5a1f; }
  .word { font-size: 96px; font-weight: 800; letter-spacing: .14em; line-height: 1; }
  .tag { position: relative; z-index: 2; font-size: 40px; letter-spacing: .3em; color: #a8a096; padding-left: .3em; }
</style></head><body>
  <div class="grid"></div><div class="glow"></div>
  <div class="row"><span class="sq"></span><span class="word">EXERCISE</span></div>
  <div class="tag">先查后练 · 健身知识库</div>
</body></html>`;

try {
  const browser = await chromium.launch({ channel: CHANNEL });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: "zh-CN" });
  const rows = [];
  for (const c of cards) {
    await page.setContent(c.html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(120);
    const file = path.join(OUT, c.file);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
    if (!existsSync(file)) throw new Error(`缺少 ${file}`);
    const kb = Math.round(statSync(file).size / 1024);
    if (kb < 25) throw new Error(`${c.file} 只有 ${kb} KB，像是没渲染出来`);
    rows.push(`  ${c.file}  ${kb} KB`);
  }
  const avatar = await browser.newPage({
    viewport: { width: AVATAR, height: AVATAR },
    deviceScaleFactor: 1,
    locale: "zh-CN",
  });
  await avatar.setContent(avatarHtml, { waitUntil: "load" });
  await avatar.evaluate(() => document.fonts.ready);
  await avatar.waitForTimeout(120);
  const avatarFile = path.join(OUT, "avatar-1000.png");
  await avatar.screenshot({ path: avatarFile, clip: { x: 0, y: 0, width: AVATAR, height: AVATAR } });
  if (!existsSync(avatarFile)) throw new Error(`缺少 ${avatarFile}`);
  const avatarKb = Math.round(statSync(avatarFile).size / 1024);
  if (avatarKb < 15) throw new Error(`avatar-1000.png 只有 ${avatarKb} KB，像是没渲染出来`);
  rows.push(`  avatar-1000.png  ${avatarKb} KB`);
  await browser.close();
  console.log(`共 ${rows.length} 张：`);
  for (const r of rows) console.log(r);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
}
