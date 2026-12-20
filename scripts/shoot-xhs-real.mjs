/**
 * 小红书配图 · 「真人手写版」（2026-12-20 起，按用户要求：降 AI 感 / 加人感 / 多表情 / 去模板化）。
 *
 * 背景：xhs-01b 被平台判为 AI 制作并封禁；旧版 5 图统一模板（同版式、编号 01/02/03、同款页脚）AI 感重。
 * 本版原则：
 *   - 每篇一种版式语法：01 实拍+便签、02 实拍+手写便签、03 方格本+拍立得；不再统一模板；
 *   - 字体用 方正舒体(FZShuTi) + 楷体(KaiTi) 手写感，不做海报式粗黑标题；
 *   - 大量 emoji 贴纸/手绘胶带/荧光笔划重点/歪一点的照片，少用并排句与编号列表；
 *   - 三篇 15 张照片两两不重复（Pexels 免费授权，免署名；原图只放 .cache/xhs-photos，不入库）；
 *   - 图片不写网址/二维码/logo；站名只在结尾卡轻提一次；无 AI 水印、无 EXIF/文本块（PNG 仅像素数据）。
 *
 * 依赖：.cache/xhs-photos/<pexels-id>.jpg（缺了自动下载）
 * 输出：public/press/xhs-real/xhs-0{1,2,3}-{1..5}.png
 * 用法：node scripts/shoot-xhs-real.mjs
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const PHOTOS = ".cache/xhs-photos";
const OUT = "public/press/xhs-real";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";
const W = 1080;
const H = 1440;

for (const d of [PHOTOS, OUT]) mkdirSync(d, { recursive: true });

/**
 * Pexels 免费授权图（Pexels License：免署名、可商用/可修改）。
 * 来源 URL 存 docs/41 §2.5 的素材表；三篇互不重复。
 */
const PHOTO_IDS = {
  /* 01 器械篇 */
  p01cover: 13106809, // woman at squat rack, dark gym
  p01a: 30672398, // man at cable machine (lat pulldown)
  p01b: 14440147, // squat rack / home gym
  p01c: 7992058, // woman stretching on floor (legs)
  p01end: 41678218, // dumbbell rack, teal
  /* 02 肌肉篇 */
  p02cover: 3490363, // man bench pressing dumbbells
  p02a: 13219899, // woman working out (chest/arms)
  p02b: 39193394, // loaded barbell plates close-up
  p02c: 32610337, // barbell + plates on rubber floor
  p02end: 1552252, // dark barbell on floor
  /* 03 训练记录篇 */
  p03cover: 28455330, // man on bench drinking water
  p03a: 40006615, // bright gym with treadmill
  p03b: 1552242, // battle ropes
  p03c: 33966785, // gym interior vertical
  p03end: 1954524, // man on treadmill
};

const ensurePhoto = async (id) => {
  const file = path.join(PHOTOS, `${id}.jpg`);
  if (existsSync(file)) return file;
  const res = await fetch(`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`);
  if (!res.ok) throw new Error(`Pexels ${id} 下载失败：${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
};
const img = (file) => `data:image/jpeg;base64,${readFileSync(file).toString("base64")}`;

const CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; }
  body { font-family: "KaiTi", "FZShuTi", "STKaiti", serif; color: #2a231b; -webkit-font-smoothing: antialiased; }
  .card { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: #f8f2e6; }
  .hand { font-family: "FZShuTi", "KaiTi", "STKaiti", cursive; }
  .kai { font-family: "KaiTi", "STKaiti", serif; }
  .bg { position: absolute; inset: 0; }
  .bg img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .shade::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(10,9,8,.62) 0%, rgba(10,9,8,.16) 32%, rgba(10,9,8,.10) 52%, rgba(10,9,8,.90) 100%); }
  .chip { position: absolute; left: 52px; top: 54px; z-index: 5; font-family: "FZShuTi","KaiTi",cursive; font-size: 40px; line-height: 1; color: #3a2a16; background: #ffd27a; padding: 14px 26px 16px; border-radius: 8px; transform: rotate(-3deg); box-shadow: 0 6px 18px rgba(0,0,0,.22); }
  .chip::after { content: ""; position: absolute; left: 14px; right: 14px; bottom: -10px; height: 22px; background: rgba(245,217,160,.55); transform: rotate(2deg); border-radius: 3px; z-index: -1; }
  .cover-bottom { position: absolute; left: 60px; right: 54px; bottom: 62px; z-index: 4; display: flex; flex-direction: column; }
  .cover-title { font-family: "FZShuTi", "KaiTi", cursive; color: #fffaf0; font-size: 112px; line-height: 1.12; letter-spacing: .01em; text-shadow: 0 4px 0 rgba(0,0,0,.28), 0 10px 34px rgba(0,0,0,.5); }
  .cover-title em { font-style: normal; color: #ffb26b; }
  .cover-sub { margin-top: 26px; font-family: "KaiTi", serif; font-size: 42px; line-height: 1.5; color: #fdf6e6; text-shadow: 0 2px 10px rgba(0,0,0,.75); }
  .cover-sub b { color: #ffd27a; font-weight: 400; }
  .cover-foot { margin-top: 24px; font-family: "KaiTi", serif; font-size: 30px; color: rgba(255,248,232,.82); letter-spacing: .02em; }
  .sticker { position: absolute; z-index: 6; line-height: 1; filter: drop-shadow(0 8px 14px rgba(0,0,0,.28)); }
  .swash { position: absolute; z-index: 3; }

  /* 便签卡：实拍上半 + 歪便签纸 */
  .paper { position: absolute; left: 44px; right: 44px; top: 486px; bottom: 46px; background: #fffdf7; border-radius: 20px; box-shadow: 0 18px 44px rgba(40,28,12,.26); transform: rotate(-0.7deg); padding: 52px 54px 40px; z-index: 3; background-image: radial-gradient(rgba(140,105,60,.08) 1px, transparent 1px); background-size: 7px 7px; }
  .paper::before { content: ""; position: absolute; top: -20px; left: 70px; width: 158px; height: 46px; background: rgba(245,214,160,.82); transform: rotate(-5deg); box-shadow: 0 2px 6px rgba(0,0,0,.10); }
  .paper::after { content: ""; position: absolute; top: -16px; right: 84px; width: 132px; height: 42px; background: rgba(245,214,160,.72); transform: rotate(4deg); box-shadow: 0 2px 6px rgba(0,0,0,.10); }
  .ptag { display: inline-block; font-family: "FZShuTi","KaiTi",cursive; font-size: 46px; line-height: 1; color: #fff; background: #e8541c; padding: 10px 26px 12px; border-radius: 10px; transform: rotate(-1.6deg); box-shadow: 0 4px 12px rgba(180,60,10,.28); }
  .ptag-sub { display: inline-block; margin-left: 16px; font-family: "KaiTi", serif; font-size: 34px; color: #8a7760; vertical-align: 6px; }
  .ln { font-family: "KaiTi", "STKaiti", serif; font-size: 41px; line-height: 1.52; margin-top: 20px; color: #2a231b; letter-spacing: .005em; }
  .ln:first-of-type { margin-top: 26px; }
  .mk { background: linear-gradient(180deg, transparent 50%, #ffd98a 50%, #ffd98a 93%, transparent 93%); padding: 0 3px; }
  .rd { color: #cf4a17; }
  .small { margin-top: 18px; font-family: "KaiTi", serif; font-size: 29px; line-height: 1.42; color: #8a7760; }
  .doodle { position: absolute; right: 44px; bottom: 30px; z-index: 4; }
  .polaroid { position: absolute; z-index: 5; background: #fff; padding: 14px 14px 58px; box-shadow: 0 14px 34px rgba(40,28,12,.26); }
  .polaroid img { display: block; width: 100%; object-fit: cover; }
  .polaroid .cap { position: absolute; left: 0; right: 0; bottom: 12px; text-align: center; font-family: "KaiTi", serif; font-size: 29px; color: #6f6252; }
  .polaroid::before { content: ""; position: absolute; top: -16px; left: 50%; width: 130px; height: 38px; margin-left: -65px; background: rgba(245,214,160,.82); transform: rotate(-3deg); box-shadow: 0 2px 5px rgba(0,0,0,.12); }

  /* 方格本卡 */
  .grid { position: absolute; inset: 0; background-color: #fbf7ec; background-image: linear-gradient(rgba(120,140,160,.15) 1px, transparent 1px), linear-gradient(90deg, rgba(120,140,160,.15) 1px, transparent 1px); background-size: 56px 56px; }
  .grid-note { position: absolute; z-index: 3; }
  .gtitle { font-family: "FZShuTi","KaiTi",cursive; font-size: 72px; line-height: 1.18; color: #2a231b; transform: rotate(-1.2deg); }
  .gtitle em { font-style: normal; color: #cf4a17; }
  .glines { position: absolute; left: 66px; right: 66px; z-index: 4; }
  .glines .ln { font-size: 39px; line-height: 1.5; margin-top: 20px; }
  .formula { display: inline-block; font-family: "FZShuTi","KaiTi",cursive; font-size: 58px; color: #2a231b; background: #ffe6a6; padding: 8px 22px 12px; border-radius: 10px; transform: rotate(-1deg); box-shadow: 0 4px 10px rgba(150,110,40,.18); }

  /* 结尾卡 */
  .end-bottom { position: absolute; left: 62px; right: 66px; bottom: 62px; z-index: 4; display: flex; flex-direction: column; }
  .end-title { font-family: "FZShuTi","KaiTi",cursive; font-size: 104px; line-height: 1.14; color: #fffaf0; text-shadow: 0 4px 0 rgba(0,0,0,.25), 0 10px 30px rgba(0,0,0,.5); }
  .end-title em { font-style: normal; color: #ffb26b; }
  .end-body { margin-top: 24px; font-family: "KaiTi", serif; font-size: 41px; line-height: 1.52; color: #fdf6e6; text-shadow: 0 2px 10px rgba(0,0,0,.7); }
  .end-dm { margin-top: 18px; font-family: "KaiTi", serif; font-size: 37px; color: #ffd27a; text-shadow: 0 2px 10px rgba(0,0,0,.7); }
  .end-small { margin-top: 22px; font-family: "KaiTi", serif; font-size: 28px; color: rgba(255,248,232,.82); letter-spacing: .01em; padding-right: 200px; }
  .stamp { position: absolute; right: 46px; bottom: 52px; z-index: 5; width: 150px; height: 150px; border: 5px dashed #ff8a4a; border-radius: 50%; color: #ff8a4a; font-family: "FZShuTi","KaiTi",cursive; font-size: 42px; line-height: 1.05; display: flex; align-items: center; justify-content: center; text-align: center; transform: rotate(-11deg); opacity: .92; }
`;

const htmlDoc = (body) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;

/* ---------- 封面：实拍满版 + 手写大标题 ---------- */
const coverCard = ({ chip, photo, pos = "center 40%", title, sub, foot, stickers = [] }) => htmlDoc(`
  <div class="card">
    <div class="bg"><img style="object-position:${pos}" src="${img(photo)}" alt=""></div>
    <div class="shade"></div>
    <div class="chip">${chip}</div>
    ${stickers.map((s) => `<div class="sticker" style="left:${s.x};top:${s.y};font-size:${s.size}px;transform:rotate(${s.rot}deg)">${s.e}</div>`).join("")}
    <div class="cover-bottom">
      <div class="cover-title">${title}</div>
      <div class="cover-sub">${sub}</div>
      <div class="cover-foot">${foot}</div>
    </div>
  </div>`);

/* ---------- 便签卡：实拍上半 + 歪便签纸 ---------- */
const stickyCard = ({ photo, pos = "center 35%", tag, sub = "", lines, small = "", sticker = "", stickerPos = "right:46px;top:34px", rot = -0.7, doodle = "" }) => htmlDoc(`
  <div class="card">
    <div class="bg" style="height:640px"><img style="object-position:${pos}" src="${img(photo)}" alt=""></div>
    <div class="sticker" style="font-size:96px;${stickerPos};transform:rotate(-7deg)">${sticker}</div>
    <div class="paper" style="transform:rotate(${rot}deg)">
      <div><span class="ptag">${tag}</span>${sub ? `<span class="ptag-sub">${sub}</span>` : ""}</div>
      ${lines.map((l) => `<div class="ln">${l}</div>`).join("")}
      ${small ? `<div class="small">${small}</div>` : ""}
      ${doodle ? `<div class="sticker" style="right:34px;bottom:26px;font-size:76px;transform:rotate(-6deg);filter:none">${doodle}</div>` : ""}
    </div>
  </div>`);

/* ---------- 方格本卡：方格纸 + 歪拍立得 + 手写行 ---------- */
const gridCard = ({ photo, pos = "center 40%", gtitle, caption, tapeRot = 2.6, polaroid, lines, formula = "", top = 486 }) => htmlDoc(`
  <div class="card">
    <div class="grid"></div>
    <div class="grid-note" style="left:64px;top:72px;width:${polaroid.left === "right" ? 400 : 500}px"><div class="gtitle">${gtitle}</div></div>
    <div class="polaroid" style="${polaroid.side === "right" ? "right:46px" : "left:46px"};top:${polaroid.top ?? 70}px;width:${polaroid.w ?? 430}px;transform:rotate(${tapeRot}deg)">
      <img style="height:${polaroid.h ?? 300}px;object-position:${pos}" src="${img(photo)}" alt="">
      <div class="cap">${caption}</div>
    </div>
    <div class="glines" style="top:${top}px">
      ${formula ? `<div style="margin-top:4px">${formula}</div>` : ""}
      ${lines.map((l) => `<div class="ln">${l}</div>`).join("")}
    </div>
  </div>`);

/* ---------- 结尾卡：实拍满版 + 手写标题 + 站名轻提 ---------- */
const endCard = ({ photo, pos = "center 40%", title, body, dm, small, sticker = "", stickerPos = "right:54px;top:58px", stamp = "自用笔记" }) => htmlDoc(`
  <div class="card">
    <div class="bg"><img style="object-position:${pos}" src="${img(photo)}" alt=""></div>
    <div class="shade"></div>
    ${sticker ? `<div class="sticker" style="font-size:104px;${stickerPos};transform:rotate(8deg)">${sticker}</div>` : ""}
    <div class="end-bottom">
      <div class="end-title">${title}</div>
      <div class="end-body">${body}</div>
      <div class="end-dm">${dm}</div>
      <div class="end-small">${small}</div>
    </div>
    <div class="stamp">${stamp}</div>
  </div>`);

const browser = await chromium.launch({ channel: CHANNEL });
try {
  const photos = {};
  for (const [k, id] of Object.entries(PHOTO_IDS)) photos[k] = await ensurePhoto(id);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: "zh-CN" });

  const cards = [
    /* ================= 01 器械篇 ================= */
    {
      file: "xhs-01-1.png",
      html: coverCard({
        chip: "健身小白记录 · 01",
        photo: photos.p01cover, pos: "center 28%",
        title: "第一次去健身房<br>我在器械区<br><em>罚站了十分钟</em>😭",
        sub: "3 台最常碰到的器械 怎么调、练哪、别做啥<br>我都记下来了，姐妹们自取👇",
        foot: "纯分享 ｜ 一个健身小白的自用笔记",
        stickers: [{ e: "🫠", x: "884px", y: "780px", size: 100, rot: 10 }, { e: "📝", x: "932px", y: "148px", size: 56, rot: -8 }],
      }),
    },
    {
      file: "xhs-01-2.png",
      html: stickyCard({
        photo: photos.p01a, pos: "center 28%",
        tag: "高位下拉器", sub: "练背的 💪",
        sticker: "😮‍💨", stickerPos: "right:44px;top:44px",
        lines: [
          "先把腿垫调到<span class='mk'>能压稳大腿</span>的高度，握距比肩宽一点点，正握，手腕别弯",
          "拉的时候<span class='mk'>先沉肩再拉</span>！千万别拉到脖子后面去，肩真的容易伤⚠️",
          "身子别往后仰，超过 <span class='rd'>15°</span> 就变成用腰在拉了🫠",
          "（练背日我一般第一个就拉它）",
        ],
        small: "（练背阔肌 + 肱二头肌）",
        doodle: "🫶",
      }),
    },
    {
      file: "xhs-01-3.png",
      html: stickyCard({
        photo: photos.p01b, pos: "center 42%",
        tag: "腿举机", sub: "练腿的 🦵",
        sticker: "🫨", stickerPos: "right:50px;top:40px",
        rot: 0.7,
        lines: [
          "靠背调到<span class='mk'>脚能轻松够到踏板</span>；双脚和肩一样宽踩在踏板中间，脚尖稍微外点",
          "膝盖千万别锁死！推到头也留一点点弯，不然重量全压关节上了",
          "下放别太深，腰要贴着靠背；全程握住安全手柄",
          "（我一开始还两手插兜，被朋友笑了半天😅）",
        ],
        small: "（练股四头肌 + 臀大肌）",
        doodle: "🫡",
      }),
    },
    {
      file: "xhs-01-4.png",
      html: stickyCard({
        photo: photos.p01c, pos: "center 40%",
        tag: "腿弯举机", sub: "练大腿后侧",
        sticker: "🥲", stickerPos: "right:46px;top:38px",
        lines: [
          "膝盖对准转轴那个点，踝垫压在<span class='mk'>小腿肚子靠上</span>，别压跟腱",
          "髋部贴紧垫子，别抬屁股借力",
          "下放一定要慢！控制 <span class='rd'>2 秒以上</span>，我第一次放太快，第二天走路都费劲🥲",
          "（慢放比加重量管用，真的）",
        ],
        doodle: "😮‍💨",
      }),
    },
    {
      file: "xhs-01-5.png",
      html: endCard({
        photo: photos.p01end, pos: "center 42%",
        title: "查明白了<br><em>心里就有底了</em>💪",
        body: "动作要点是我在一个叫 EXERCISE 的免费健身知识库里翻的，不用注册、手机就能开，里面收了 40 台器械、120 个动作，自己查着顺手，分享给同样怕尴尬的姐妹～",
        dm: "想要「新手第一周器械清单」文字版，私信我～",
        small: "纯分享不是广告 ｜ 身体不舒服或者有旧伤，先问医生哈",
        sticker: "📒", stickerPos: "right:80px;top:70px",
      }),
    },

    /* ================= 02 肌肉篇 ================= */
    {
      file: "xhs-02-1.png",
      html: coverCard({
        chip: "健身小白记录 · 02",
        photo: photos.p02cover, pos: "center 38%",
        title: "练胸之前<br>先搞懂<em>胸大肌</em><br>到底长在哪😭",
        sub: "我真是查完才敢卧推的…起止点、功能<br>还有 3 个练胸动作都整理好了👇",
        foot: "纯分享 ｜ 一个健身小白的自用笔记",
        stickers: [{ e: "💪", x: "900px", y: "770px", size: 100, rot: 12 }, { e: "👀", x: "932px", y: "148px", size: 56, rot: -6 }],
      }),
    },
    {
      file: "xhs-02-2.png",
      html: stickyCard({
        photo: photos.p02a, pos: "center 32%",
        tag: "胸大肌小档案", sub: "胸肌本肌",
        sticker: "🧐", stickerPos: "right:44px;top:44px",
        lines: [
          "它就长在胸口，像把小扇子：一头连在<span class='mk'>锁骨内侧、胸骨前面和第 1–6 肋软骨</span>上",
          "另一头连到上臂骨头（肱骨）的结节间沟外侧唇",
          "上臂往中间抱、往里转，都是它在干活💪",
          "所以<span class='mk'>推、夹、抱</span>练的都是它（记住这个就够用了）",
        ],
        small: "出处：Gray's Anatomy 第 42 版（解剖已校对）",
        doodle: "🧐",
      }),
    },
    {
      file: "xhs-02-3.png",
      html: stickyCard({
        photo: photos.p02b, pos: "center 45%",
        tag: "3 个练胸动作", sub: "侧重不一样",
        sticker: "🏋️", stickerPos: "right:46px;top:40px",
        rot: 0.6,
        lines: [
          "<span class='rd'>杠铃卧推</span>（中级）：肩胛骨往后缩、往下沉，眼睛在杠铃杆正下方；下放轻碰胸口，前臂垂直地面",
          "<span class='rd'>上斜哑铃卧推</span>（初级）：靠背 30–45°，角度越大越偏肩；哑铃放到胸口上沿两侧，肘约 45°",
          "<span class='rd'>龙门架夹胸</span>（初级）：滑轮比肩高，双臂画弧往胸前合，肘微屈固定住",
          "（卧推我放第一个做，夹胸留到最后收尾）",
        ],
        small: "（我一开始夹胸做着做着就变推举了😅）",
        doodle: "💪",
      }),
    },
    {
      file: "xhs-02-4.png",
      html: stickyCard({
        photo: photos.p02c, pos: "center 40%",
        tag: "我踩过的坑", sub: "别学我",
        sticker: "🙈", stickerPos: "right:44px;top:44px",
        lines: [
          "卧推老耸肩，推起来全靠肩膀较劲😅",
          "下放只放到一半就急着推……",
          "夹胸做着做着变成推举，手肘一伸一缩的",
          "起铃单靠肩甩，后来才知道要用膝盖顶送",
          "⚠️ 最要紧的一句：<span class='mk'>别让杠铃落到脖子区域</span>！大重量找人保护或者装安全销",
          "现在每次卧推前我都默念一遍，不然真的会忘😅",
        ],
        doodle: "😬",
      }),
    },
    {
      file: "xhs-02-5.png",
      html: endCard({
        photo: photos.p02end, pos: "center 50%",
        title: "先查明白<br><em>再上重量</em>💪",
        body: "解剖字段出自 Gray's Anatomy 第 42 版，动作要点是我自己整理核对过的。查这些我用的叫 EXERCISE 免费健身知识库，不用注册、手机就能开～",
        dm: "想要「胸肌日动作清单」文字版，私信我～",
        small: "纯分享不是广告 ｜ 身体不适或有伤病，先问医生哈",
        sticker: "✍️", stickerPos: "right:84px;top:70px",
      }),
    },

    /* ================= 03 训练记录篇 ================= */
    {
      file: "xhs-03-1.png",
      html: coverCard({
        chip: "健身小白记录 · 03",
        photo: photos.p03cover, pos: "center 30%",
        title: "练完就忘的姐妹<br>真的建议<br><em>随手记一笔</em>🥲",
        sub: "我记性差到上周练了啥都想不起来…<br>现在每次练完花 1 分钟，就这么记👇",
        foot: "纯分享 ｜ 一个健身小白的自用笔记",
        stickers: [{ e: "🫠", x: "880px", y: "770px", size: 96, rot: 9 }, { e: "📝", x: "932px", y: "148px", size: 56, rot: -7 }],
      }),
    },
    {
      file: "xhs-03-2.png",
      html: gridCard({
        photo: photos.p03a, pos: "center 45%", caption: "练完顺手记一下 ✍️",
        gtitle: "每次练完<br>花一分钟📝",
        polaroid: { side: "right", top: 64, w: 440, h: 310 }, tapeRot: 2.4,
        lines: [
          "我记性真的不行，上周练了啥、用多少重量，过两天全忘光😅",
          "现在每次练完：选动作 → 填次数和重量 → 点「复制上一组」，三组两下就填完了",
          "组间休息我开了 <span class='mk'>90 秒倒计时</span>，不然一坐下就刷手机忘了时间🫠",
          "不用注册也能记！数据存在手机本地，随时能导出",
        ],
      }),
    },
    {
      file: "xhs-03-3.png",
      html: gridCard({
        photo: photos.p03b, pos: "center 40%", caption: "今天的重量又涨了一点💪",
        gtitle: "总容量<br>到底怎么算🤔",
        polaroid: { side: "right", top: 64, w: 420, h: 300 }, tapeRot: -2.2,
        formula: `<span class="formula">3 组 × 8 次 × 60 kg = 1,440 kg</span>`,
        lines: [
          "也就是 <span class='mk'>1.44 吨</span>（3 次加起来 3.96 吨 ≈ 4.0 吨，它会自己算好）",
          "同样组数和次数，重量从 50 kg 涨到 60 kg，训练量就涨了 20%",
          "不是「今天练得很累」，<span class='rd'>数字才能比</span>😤",
          "（一开始我拿备忘录手算，算着算着就放弃了）",
          "现在练完直接填，三组的重量、次数、总容量它都帮我算好了，省事🥹",
        ],
      }),
    },
    {
      file: "xhs-03-4.png",
      html: gridCard({
        photo: photos.p03c, pos: "center 40%", caption: "下周再来看看有没有涨",
        gtitle: "下周打开<br>看这些👀",
        polaroid: { side: "right", top: 64, w: 420, h: 330 }, tapeRot: 2.8,
        lines: [
          "同一个动作的历史记录排在一起，涨没涨<span class='mk'>一眼就能看出来</span>",
          "「本周回顾」还能跟上周比——我上周深蹲 1.2 吨，这周 1.44 吨，涨得不多但真的爽🥹",
          "还有纪录墙，和最近 12 周的训练频率",
          "全部来自你自己记的组次，不是估算",
        ],
      }),
    },
    {
      file: "xhs-03-5.png",
      html: endCard({
        photo: photos.p03end, pos: "center 42%",
        title: "记下来的数字<br><em>都是你自己的</em>📒",
        body: "我用的记录页叫 EXERCISE 健身知识库，免费、不用注册、手机能开，数据存本机随时能导出～",
        dm: "想要「训练记录表」文字模板，私信我～",
        small: "纯分享不是广告 ｜ 有伤病或者不舒服，先记得问医生",
        sticker: "🥹", stickerPos: "right:86px;top:70px",
      }),
    },
  ];

  const rows = [];
  for (const c of cards) {
    await page.setContent(c.html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(160);
    const file = path.join(OUT, c.file);
    await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
    const kb = Math.round(statSync(file).size / 1024);
    if (kb < 80) throw new Error(`${c.file} 只有 ${kb} KB，像没渲染出来`);
    rows.push(`  ${c.file}  ${kb} KB`);
  }
  console.log(`共 ${rows.length} 张：`);
  for (const r of rows) console.log(r);
} finally {
  await browser.close();
}
