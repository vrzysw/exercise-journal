/**
 * 小红书配图 · 使用者视角「柔版」（2026-12-17 22:30 起，按用户反馈：多健身房实拍、少站内推送）。
 *
 * 与 xhs-01b（shoot-xhs-user.mjs）的区别：
 *   - 正文卡不再嵌站内页面截图；只留 1 张健身房实拍横带，站名零出现；
 *   - 结尾卡改成「整张实拍 + 一句话轻提」：不出现 logo、截图、网址、二维码、货架式卖点；
 *   - 截图只在 docs/41 里留档，不进配图。
 *
 * 依赖：.cache/xhs-photos/<pexels-id>.jpg（Pexels 免费授权，免署名；缺了自动下载，不入库）
 * 输出：public/press/xhs-user/xhs-01c-{1..5}-*.png（器械篇·柔版）
 *       public/press/xhs-user/xhs-02b-{1..5}-*.png（肌肉篇·柔版）
 *       public/press/xhs-user/xhs-03b-{1..5}-*.png（训练日志篇·柔版）
 * 用法：node scripts/shoot-xhs-soft.mjs
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const PHOTOS = ".cache/xhs-photos";
const OUT = "public/press/xhs-user";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";
const W = 1080;
const H = 1440;

for (const d of [PHOTOS, OUT]) mkdirSync(d, { recursive: true });

/** Pexels 免费授权图（免署名、可商用/可修改）；全部健身房题材。 */
const PHOTO_IDS = {
  dumbbellRack: 6389886,
  weightPlates: 27810162,
  treadmill: 1954524,
  barbellFloor: 32610337,
  womanMachine: 34433960,
  gymInterior: 33966785,
  barbellRow: 841130,
  platesCloseup: 4793229,
  barbellDark: 1552252,
  ropes: 1552242,
};
const ensurePhoto = async (id) => {
  const file = path.join(PHOTOS, `${id}.jpg`);
  if (existsSync(file)) return file;
  const res = await fetch(`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`);
  if (!res.ok) throw new Error(`Pexels ${id} 下载失败：${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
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
  .top { display: flex; justify-content: space-between; align-items: center; font-size: 26px; letter-spacing: .04em; color: var(--muted); }
  .kicker { display: inline-flex; align-items: center; gap: 12px; }
  .kicker i { width: 14px; height: 14px; background: var(--accent); display: inline-block; }
  .h1 { font-size: 86px; font-weight: 900; letter-spacing: -.02em; line-height: 1.08; margin-top: 18px; }
  .sub { font-size: 36px; line-height: 1.42; color: #4a443c; margin-top: 10px; }
  .sub b { color: var(--deep); font-weight: 800; }
  .label { font-size: 31px; font-weight: 800; color: var(--deep); letter-spacing: .04em; margin-top: 26px; display: flex; align-items: center; gap: 10px; }
  ol.steps { list-style: none; margin-top: 4px; }
  ol.steps li { display: flex; gap: 16px; font-size: 34px; line-height: 1.38; padding: 10px 0; border-bottom: 1.5px dashed var(--line); }
  ol.steps li:last-child { border-bottom: 0; }
  ol.steps .n { flex: 0 0 auto; font-weight: 900; color: var(--accent); font-size: 31px; padding-top: 4px; }
  .band { border-radius: 22px; overflow: hidden; flex: 1 1 auto; min-height: 240px; margin-top: 24px; box-shadow: 0 10px 30px rgba(40,30,20,.14); }
  .band img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .note { font-size: 24px; color: var(--muted); margin-top: 14px; text-align: right; }
  .warn { background: #fff1ea; border-left: 8px solid var(--accent); border-radius: 0 16px 16px 0; padding: 16px 26px 18px; margin-top: 24px; }
  .warn .label { margin-top: 0; }
  .warn ul { list-style: none; margin-top: 4px; }
  .warn li { font-size: 32px; line-height: 1.45; padding: 5px 0; display: flex; gap: 12px; }
  .warn li::before { content: "✕"; color: var(--accent); font-weight: 900; flex: 0 0 auto; }
  .tip { margin-top: 22px; background: var(--surface); border: 2px dashed #d9cfbd; border-radius: 16px; padding: 16px 24px; font-size: 30px; line-height: 1.45; color: #4a443c; }
  .tip b { color: var(--deep); }
  /* 封面 / 结尾：整张实拍 */
  .card.dark { padding: 0; background: #0d0c0b; color: #fff; }
  .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 40%; }
  .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(8,7,6,.68) 0%, rgba(8,7,6,.16) 32%, rgba(8,7,6,.52) 60%, rgba(8,7,6,.95) 100%); }
  .cover-top { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; padding: 56px 60px 0; font-size: 27px; letter-spacing: .05em; color: #e9e2d6; }
  .chip { background: var(--accent); color: #150d08; font-weight: 800; padding: 8px 20px; border-radius: 999px; font-size: 27px; letter-spacing: .02em; }
  .cover-body { position: relative; z-index: 2; margin-top: auto; padding: 0 60px 62px; }
  .cover-title { font-size: 104px; font-weight: 900; line-height: 1.14; letter-spacing: -.02em; text-shadow: 0 4px 24px rgba(0,0,0,.45); }
  .cover-title em { font-style: normal; color: var(--accent); }
  .cover-sub { margin-top: 28px; font-size: 41px; line-height: 1.42; color: #f2ede4; font-weight: 500; }
  .cover-sub b { color: #ffd666; font-weight: 800; }
  .cover-foot { margin-top: 34px; font-size: 27px; color: #cbc3b5; letter-spacing: .08em; }
  .ptag { font-size: 25px; color: #b9b1a4; letter-spacing: .08em; }
  /* 动作卡 */
  .act { background: var(--surface); border: 1.5px solid var(--line); border-radius: 18px; padding: 20px 26px 22px; margin-top: 16px; position: relative; }
  .act h3 { font-size: 40px; font-weight: 900; letter-spacing: -.01em; }
  .act .lv { position: absolute; right: 22px; top: 24px; background: var(--deep); color: #fff; font-size: 23px; font-weight: 700; padding: 5px 14px; border-radius: 8px; }
  .act .cu { font-size: 31px; line-height: 1.46; color: #3d3831; margin-top: 8px; }
  .act .cu b { color: var(--deep); }
  /* 肌肉档案卡 */
  .fact { border-top: 1.5px solid var(--line); padding: 16px 0 14px; display: flex; gap: 20px; font-size: 33px; line-height: 1.45; }
  .fact:last-of-type { border-bottom: 1.5px solid var(--line); }
  .fact .k { flex: 0 0 104px; color: var(--deep); font-weight: 800; }
  .one { margin-top: 22px; background: var(--deep); color: #fff; border-radius: 16px; padding: 18px 26px; font-size: 36px; font-weight: 800; line-height: 1.4; }
  /* 结尾：轻提一句 */
  .end-top { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; padding: 56px 60px 0; font-size: 27px; letter-spacing: .05em; color: #e9e2d6; }
  .end-body { position: relative; z-index: 2; margin-top: auto; padding: 0 60px 62px; }
  .end-k { font-size: 32px; color: #f2ede4; font-weight: 700; letter-spacing: .02em; }
  .end-h { font-size: 84px; font-weight: 900; line-height: 1.16; letter-spacing: -.02em; margin-top: 18px; text-shadow: 0 4px 24px rgba(0,0,0,.4); }
  .end-h em { font-style: normal; color: var(--accent); }
  .end-p { margin-top: 26px; font-size: 35px; line-height: 1.5; color: #e9e2d6; }
  .end-s { margin-top: 24px; font-size: 27px; color: #cbc3b5; }
  /* 总容量卡 */
  .calc { background: var(--surface); border: 1.5px solid var(--line); border-radius: 18px; padding: 20px 28px 24px; margin-top: 22px; }
  .calc .exp { font-size: 34px; font-weight: 800; }
  .calc .big { font-size: 76px; font-weight: 900; color: var(--deep); margin-top: 4px; letter-spacing: -.02em; }
  .calc .big small { font-size: 31px; font-weight: 700; color: #6b6357; margin-left: 12px; letter-spacing: 0; }
  .brow { display: flex; align-items: center; gap: 16px; margin-top: 18px; }
  .brow .cap { flex: 0 0 240px; font-size: 25px; color: #4a443c; white-space: nowrap; }
  .brow .trk { flex: 1; height: 22px; background: #efe7da; border-radius: 999px; overflow: hidden; }
  .brow .trk i { display: block; height: 100%; background: var(--deep); border-radius: 999px; }
  .brow .val { flex: 0 0 96px; text-align: right; font-size: 29px; font-weight: 900; white-space: nowrap; }
`;

/* ---------- 通用卡：封面 / 结尾 ---------- */
const coverHtml = ({ chip, photo, photoPos = "center 40%", title, sub, foot }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card dark">
    <img class="bg" style="object-position:${photoPos}" src="${img(photo)}" alt="">
    <div class="shade"></div>
    <div class="cover-top"><span class="chip">${esc(chip)}</span><span class="ptag">图 / Pexels</span></div>
    <div class="cover-body">
      <div class="cover-title">${title}</div>
      <div class="cover-sub">${sub}</div>
      <div class="cover-foot">${esc(foot)}</div>
    </div>
  </div></body></html>`;

const endHtml = ({ photo, photoPos = "center 45%", kicker, title, body, small }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card dark">
    <img class="bg" style="object-position:${photoPos}" src="${img(photo)}" alt="">
    <div class="shade"></div>
    <div class="end-top"><span class="kicker" style="color:#e9e2d6"><i style="background:var(--accent);width:14px;height:14px;display:inline-block"></i>${esc(kicker)}</span><span class="ptag">纯分享</span></div>
    <div class="end-body">
      <div class="end-h">${title}</div>
      <div class="end-p">${body}</div>
      <div class="end-s">${esc(small)}</div>
    </div>
  </div></body></html>`;

/* ---------- 器械卡（无站名、无截图；实拍横带） ---------- */
const machineCard = ({ idx, tag, title, target, steps, dont, tip, photo, photoPos = "center 55%" }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>新手器械笔记 · 0${idx} / ${esc(tag)}</span><span>第 ${idx} 台</span></div>
    <div class="h1">${esc(title)}</div>
    <div class="sub">练 <b>${esc(target)}</b>，我查到的是这样调的 👇</div>
    <div class="label">上机怎么调</div>
    <ol class="steps">${steps.map((s, i) => `<li><span class="n">0${i + 1}</span><span>${esc(s)}</span></li>`).join("")}</ol>
    <div class="warn">
      <div class="label">先别做</div>
      <ul>${dont.map((s) => `<li><span>${esc(s)}</span></li>`).join("")}</ul>
    </div>
    <div class="tip">${tip}</div>
    <div class="band"><img style="object-position:${photoPos}" src="${img(photo)}" alt=""></div>
    <div class="note">纯个人功课，不是教练；拿不准就问现场教练～</div>
  </div></body></html>`;

/* ---------- 肌肉档案卡 ---------- */
const muscleCard = ({ photo, photoPos = "center 45%" }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>练胸前先搞懂 · 01 / 胸大肌</span><span>胸肌日</span></div>
    <div class="h1">胸大肌到底<br>长在哪？</div>
    <div class="sub">卧推、夹胸都在练它，先认清 <b>起点 / 止点 / 功能</b> 👇</div>
    <div class="fact"><span class="k">起点</span><span>锁骨内侧半、胸骨前面及第 1–6 肋软骨、腹直肌鞘前层</span></div>
    <div class="fact"><span class="k">止点</span><span>肱骨大结节嵴（结节间沟外侧唇）</span></div>
    <div class="fact"><span class="k">功能</span><span>让上臂内收、内旋；水平内收——把手臂从身体两侧抱回胸前</span></div>
    <div class="one">一句话记住：推、夹、抱，都是它 💪</div>
    <div class="band"><img style="object-position:${photoPos}" src="${img(photo)}" alt=""></div>
    <div class="note">字段出处：Gray's Anatomy 第 42 版（已校对）；纯个人笔记，非医疗建议～</div>
  </div></body></html>`;

/* ---------- 动作卡 ---------- */
const ACTIONS = [
  { name: "杠铃卧推", lv: "中级", cue: "肩胛后缩下沉，眼睛在杠铃正下方；<b>下放至胸部轻触</b>，前臂垂直地面；推起时别耸肩" },
  { name: "上斜哑铃卧推", lv: "初级", cue: "靠背调到 <b>30–45°</b>，角度越大越偏肩；哑铃下放到胸上缘两侧，肘部约 45° 夹角" },
  { name: "龙门架夹胸", lv: "初级", cue: "滑轮设在高于肩的位置；<b>双臂画弧在胸前合拢</b>，肘部保持微屈固定，回程打开到有拉伸感就行" },
];
const actionsCard = ({ photo, photoPos = "center 55%" }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>练胸前先搞懂 · 02 / 三个动作</span><span>胸肌日</span></div>
    <div class="h1">3 个练胸动作，<br>我这样记</div>
    <div class="sub">都是练胸，但<b>侧重不一样</b>；先记动作要点，再谈重量 👇</div>
    ${ACTIONS.map((a) => `<div class="act"><h3>${esc(a.name)}</h3><span class="lv">${esc(a.lv)}</span><div class="cu">${a.cue}</div></div>`).join("")}
    <div class="band"><img style="object-position:${photoPos}" src="${img(photo)}" alt=""></div>
    <div class="note">动作要点是个人整理，不是权威教材；拿不准就问教练～</div>
  </div></body></html>`;

/* ---------- 避坑卡 ---------- */
const mistakesCard = ({ photo, photoPos = "center 55%" }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>练胸前先搞懂 · 03 / 先别做</span><span>胸肌日</span></div>
    <div class="h1">练胸最容易<br>白练的 4 个细节</div>
    <div class="sub">动作没做对，重量再大也<b>练不到点子上</b>，还容易伤 👇</div>
    <div class="warn" style="margin-top:30px">
      <div class="label">先别做 / 要留意</div>
      <ul>
        <li><span>卧推别耸肩：推起时保持肩胛稳定，肩胛后缩下沉</span></li>
        <li><span>下放别只到一半：下放至胸部轻触，前臂垂直地面</span></li>
        <li><span>夹胸别做成推举：肘角保持恒定、微屈固定，否则变成推举</span></li>
        <li><span>起铃别单靠肩甩：哑铃用膝盖顶送；大重量找人保护或装安全销</span></li>
      </ul>
    </div>
    <div class="tip">还有一句：<b>不要让杠铃落在颈部区域</b>；有伤病或身体不适，先问医生再练。</div>
    <div class="band"><img style="object-position:${photoPos}" src="${img(photo)}" alt=""></div>
    <div class="note">纯个人整理，不是教练；动作以现场教练指导为准～</div>
  </div></body></html>`;

/* ---------- 训练日志卡 1：3 步记一笔 ---------- */
const logStepsCard = ({ photo, photoPos = "center 50%" }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>新手训练记录 · 01 / 记一笔</span><span>练完顺手</span></div>
    <div class="h1">3 步，<br>记下这一笔</div>
    <div class="sub">练完顺手 1 分钟，<b>不用手算</b> 👇</div>
    <div class="label">记一笔的 3 步</div>
    <ol class="steps">
      <li><span class="n">01</span><span>选动作、填次数和重量（比如「杠铃深蹲」8 次 × 60 kg）</span></li>
      <li><span class="n">02</span><span>点「+ 复制上一组」，3 组两下填完；<b>总容量自动算</b></span></li>
      <li><span class="n">03</span><span>组间休息用 90 秒计时；不写库也能用，数据在本机</span></li>
    </ol>
    <div class="tip">一句话：<b>先记下来</b>，才看得见进步。</div>
    <div class="band"><img style="object-position:${photoPos}" src="${img(photo)}" alt=""></div>
    <div class="note">纯个人习惯分享，不是教练；动作以现场教练指导为准～</div>
  </div></body></html>`;

/* ---------- 训练日志卡 2：总容量 ---------- */
const logVolumeCard = ({ photo, photoPos = "center 50%" }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>新手训练记录 · 02 / 总容量</span><span>练完顺手</span></div>
    <div class="h1">总容量 =<br>次数 × 重量</div>
    <div class="sub">不是「今天练得很累」，<b>数字才能比</b> 👇</div>
    <div class="calc">
      <div class="exp">3 组 × 8 次 × 60 kg</div>
      <div class="big">1,440 kg<small>= 1.44 吨</small></div>
    </div>
    <div class="brow"><span class="cap">50 kg × 8 × 3</span><span class="trk"><i style="width:76%"></i></span><span class="val">1.2 吨</span></div>
    <div class="brow"><span class="cap">55 kg × 8 × 3</span><span class="trk"><i style="width:84%"></i></span><span class="val">1.32 吨</span></div>
    <div class="brow"><span class="cap">60 kg × 8 × 3</span><span class="trk"><i style="width:92%"></i></span><span class="val">1.44 吨</span></div>
    <div class="tip">同一个动作、同样 3 组 × 8 次，重量从 50 kg 到 60 kg，训练量就<b>涨 20%</b>。</div>
    <div class="band"><img style="object-position:${photoPos}" src="${img(photo)}" alt=""></div>
    <div class="note">算法：总容量 = 次数 × 重量；示例数字仅作演示～</div>
  </div></body></html>`;

/* ---------- 训练日志卡 3：记完看什么 ---------- */
const logProgressCard = ({ photo, photoPos = "center 50%" }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="card">
    <div class="top"><span class="kicker"><i></i>新手训练记录 · 03 / 看进度</span><span>练完顺手</span></div>
    <div class="h1">下周打开，<br>涨没涨一眼看见</div>
    <div class="sub">记下来的每一组，都会变成<b>能对比的进度</b> 👇</div>
    <div style="margin-top:18px">
      <div class="fact"><span class="k">按动作</span><span>同一个动作的历史排在一起，涨没涨一眼看见</span></div>
      <div class="fact"><span class="k">本周</span><span>练了几次、总容量多少，和上周比</span></div>
      <div class="fact"><span class="k">纪录</span><span>按单组最大重量排的纪录墙</span></div>
      <div class="fact"><span class="k">频率</span><span>最近 12 周，每周练了几次</span></div>
    </div>
    <div class="tip">全部来自你自己记的组次，<b>不是估算</b>。</div>
    <div class="band"><img style="object-position:${photoPos}" src="${img(photo)}" alt=""></div>
    <div class="note">纯个人习惯分享，不是教练；身体不适或有伤病，先问医生～</div>
  </div></body></html>`;

const browser = await chromium.launch({ channel: CHANNEL });
try {
  const photos = {};
  for (const [k, id] of Object.entries(PHOTO_IDS)) photos[k] = await ensurePhoto(id);

  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: "zh-CN" });

  const cards = [
    /* ===== 器械篇 · 柔版（xhs-01c） ===== */
    { file: "xhs-01c-1-cover.png", html: coverHtml({
      chip: "健身小白笔记 · 01", photo: photos.dumbbellRack, photoPos: "center 42%",
      title: "第一次去健身房<br>先别急着<em>上器械</em>",
      sub: "我把最常碰到的 <b>3 台</b> 搞懂了<br>怎么调、练哪、<b>先别做什么</b>，都整理好了👇",
      foot: "纯分享 ｜ 一个健身小白的自用笔记",
    }), min: 120 },
    { file: "xhs-01c-2-lat-pulldown.png", html: machineCard({
      idx: 1, tag: "高位下拉器", title: "高位下拉器", target: "背阔肌 + 肱二头肌",
      steps: ["调整腿垫高度，让大腿被稳稳压住", "握距略宽于肩，正握，手腕保持中立", "起始时手臂伸直但肩胛不上提"],
      dont: ["不要拉到颈后：肩关节外旋位下拉容易损伤", "身体后仰不超过 15°，避免用腰发力"],
      tip: "一句话记住：<b>先沉肩，再下拉</b>。",
      photo: photos.womanMachine, photoPos: "center 38%",
    }), min: 90 },
    { file: "xhs-01c-3-leg-press.png", html: machineCard({
      idx: 2, tag: "腿举机", title: "腿举机", target: "股四头肌 + 臀大肌",
      steps: ["座椅靠背调到与手柄能轻松够到的位置", "双脚与肩同宽踩在踏板中部，脚尖略外展", "确认安全限位卡杆在起始位"],
      dont: ["膝盖不要锁死：锁死承重全压在关节上", "下放过深会让骨盆后倾、腰椎离开靠背", "回放时始终握住安全手柄"],
      tip: "最常被提醒的一句：<b>膝盖别锁死</b>。",
      photo: photos.platesCloseup, photoPos: "center 40%",
    }), min: 90 },
    { file: "xhs-01c-4-leg-curl.png", html: machineCard({
      idx: 3, tag: "腿弯举机", title: "腿弯举机", target: "股二头肌、半腱肌、半膜肌",
      steps: ["俯卧或坐姿版本都要让膝关节对准转轴", "踝垫压在小腿跟上方，不要压跟腱上", "髋部贴紧垫面，避免抬臀借力"],
      dont: ["腘绳肌拉伤多发生下放太快，离心段控制 2 秒以上", "腰部不要塌成反弓，腹部收紧"],
      tip: "大腿后侧很吃<b>离心控制</b>，慢放比加重量管用。",
      photo: photos.barbellDark, photoPos: "center 50%",
    }), min: 90 },
    { file: "xhs-01c-5-end.png", html: endHtml({
      photo: photos.barbellFloor, photoPos: "center 30%",
      kicker: "最后说下我在哪查的",
      title: "动作要领，<br>是在一个<em>免费知识库</em><br>里翻的",
      body: "叫 EXERCISE 健身知识库——不用注册，手机也能开。自己查着方便，顺手分享一下～",
      small: "纯分享不是广告；身体不适或有伤病，先问医生。",
    }), min: 120 },

    /* ===== 肌肉篇 · 柔版（xhs-02b） ===== */
    { file: "xhs-02b-1-cover.png", html: coverHtml({
      chip: "健身小白笔记 · 02", photo: photos.barbellFloor, photoPos: "center 42%",
      title: "练胸之前<br>先搞懂<em>胸大肌</em>",
      sub: "我把它的起止点、功能，<br>还有 <b>3 个练胸动作</b> 都整理好了👇",
      foot: "纯分享 ｜ 一个健身小白的自用笔记",
    }), min: 120 },
    { file: "xhs-02b-2-muscle.png", html: muscleCard({ photo: photos.womanMachine, photoPos: "center 36%" }), min: 90 },
    { file: "xhs-02b-3-actions.png", html: actionsCard({ photo: photos.barbellRow, photoPos: "center 42%" }), min: 90 },
    { file: "xhs-02b-4-mistakes.png", html: mistakesCard({ photo: photos.treadmill, photoPos: "center 45%" }), min: 90 },
    { file: "xhs-02b-5-end.png", html: endHtml({
      photo: photos.gymInterior, photoPos: "center 40%",
      kicker: "最后说下我在哪查的",
      title: "这些动作和肌肉信息，<br>是在一个<em>免费知识库</em><br>里翻的",
      body: "叫 EXERCISE 健身知识库——不用注册，手机也能开。自己查着方便，顺手分享一下～",
      small: "纯分享不是广告；身体不适或有伤病，先问医生。",
    }), min: 120 },

    /* ===== 训练日志篇 · 柔版（xhs-03b） ===== */
    { file: "xhs-03b-1-cover.png", html: coverHtml({
      chip: "健身小白笔记 · 03", photo: photos.barbellDark, photoPos: "center 50%",
      title: "练完就忘？<br>3 步记下<em>这一笔</em>",
      sub: "不用注册，打开就能记<br>重量 × 次数 × 组数，<b>总容量自动算</b>👇",
      foot: "纯分享 ｜ 一个健身小白的自用笔记",
    }), min: 120 },
    { file: "xhs-03b-2-steps.png", html: logStepsCard({ photo: photos.ropes, photoPos: "center 45%" }), min: 90 },
    { file: "xhs-03b-3-volume.png", html: logVolumeCard({ photo: photos.weightPlates, photoPos: "center 50%" }), min: 90 },
    { file: "xhs-03b-4-progress.png", html: logProgressCard({ photo: photos.treadmill, photoPos: "center 50%" }), min: 90 },
    { file: "xhs-03b-5-end.png", html: endHtml({
      photo: photos.gymInterior, photoPos: "center 42%",
      kicker: "最后说下我记在哪",
      title: "记下来的数字，<br>都是<em>你自己的</em>",
      body: "不用注册，打开就能记，手机也能开；数据存在本机，想走随时导出。我用的记录页叫 EXERCISE 健身知识库，自己记着方便，顺手分享～",
      small: "纯分享不是广告；想要「训练记录表」文字模板，私信我～",
    }), min: 120 },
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
  console.log(`共 ${rows.length} 张：`);
  for (const r of rows) console.log(r);
} finally {
  await browser.close();
}
