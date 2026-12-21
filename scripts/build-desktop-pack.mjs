#!/usr/bin/env node
/**
 * 生成桌面「EXERCISE 多平台推广」发布包（按天 → 平台 → 图文/视频 组织）。
 *
 * 用法：node scripts/build-desktop-pack.mjs
 *   - 会先把各平台 copy.md 里的主站链接补上 UTM（幂等；写回 promo/multiplatform/<平台>/copy.md）
 *   - 再把素材 + 文案复制到桌面：C:\Users\<你>\Desktop\EXERCISE多平台推广\<天>\<平台>\{文案.md, 图文/, 视频/}
 *
 * 桌面文件夹若已存在：只覆盖本脚本生成的文件（素材/文案/清单模板），不会删除你自己新增的文件。
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SRC = path.join(ROOT, "promo", "multiplatform");
const DESKTOP = path.join(os.homedir(), "Desktop", "EXERCISE多平台推广");
const CAMP = "mp-gym101";
const SITE = "https://www.exercise-journal.com";

const utm = (source, medium) => `utm_source=${source}&utm_medium=${medium}&utm_campaign=${CAMP}`;

/* ---------- 1) 给 copy.md 的链接补 UTM（幂等） ---------- */
const UTM_TARGETS = [
  ["x", "x", "social"],
  ["bilibili", "bilibili", "video"],
  ["youtube", "youtube", "video"],
  ["instagram", "instagram", "bio"],
  ["tiktok", "tiktok", "bio"],
  ["weibo", "weibo", "social"],
  ["zhihu", "zhihu", "answer"],
];

function addUtm(text, source, medium) {
  const q = utm(source, medium);
  let out = text;
  out = out.replace(/https:\/\/www\.exercise-journal\.com\/promo(?!\?utm_)/g, `${SITE}/promo?${q}`);
  out = out.replace(/https:\/\/www\.exercise-journal\.com(?![\/?])/g, `${SITE}/?${q}`);
  // 纯 www（微博正文）
  out = out.replace(/(?<![/\w])www\.exercise-journal\.com(?![/?\w])/g, `${SITE}/?${q}`);
  return out;
}

for (const [dir, src, med] of UTM_TARGETS) {
  const p = path.join(SRC, dir, "copy.md");
  const before = fs.readFileSync(p, "utf8");
  const after = addUtm(before, src, med);
  if (after !== before) {
    fs.writeFileSync(p, after, "utf8");
    console.log(`UTM 已更新：promo/multiplatform/${dir}/copy.md`);
  }
}

/* ---------- 2) 计划：天 → 平台 ---------- */
const PLATFORM_CFG = {
  douyin: {
    assets: [
      ["video.mp4", "视频/video.mp4"],
      ["cover.png", "视频/cover.png"],
    ],
    extra: [],
  },
  x: {
    assets: [
      ["card-1-atlas.png", "图文/card-1-atlas.png"],
      ["card-2-machines.png", "图文/card-2-machines.png"],
      ["card-3-journal.png", "图文/card-3-journal.png"],
    ],
    extra: [],
  },
  tiktok: {
    assets: [
      ["video.mp4", "视频/video.mp4"],
      ["cover.png", "视频/cover.png"],
    ],
    extra: [["instagram/carousel-1..5.png", "（本包只含视频，图文版可跳过）"]],
  },
  bilibili: {
    assets: [
      ["video.mp4", "视频/video.mp4"],
      ["cover.png", "视频/cover.png"],
    ],
    extra: [],
  },
  weibo: {
    assets: [
      ["card-1.png", "图文/card-1.png"],
      ["card-2.png", "图文/card-2.png"],
      ["card-3.png", "图文/card-3.png"],
      ["card-4.png", "图文/card-4.png"],
    ],
    extra: [["weibo/card-1..4.png", "图文/card-1.png ~ 图文/card-4.png"]],
  },
  instagram: {
    assets: [
      ["carousel-1.png", "图文/carousel-1.png"],
      ["carousel-2.png", "图文/carousel-2.png"],
      ["carousel-3.png", "图文/carousel-3.png"],
      ["carousel-4.png", "图文/carousel-4.png"],
      ["carousel-5.png", "图文/carousel-5.png"],
      ["reel.mp4", "视频/reel.mp4"],
      ["../tiktok/cover.png", "视频/reel-cover.png"],
    ],
    extra: [
      ["instagram/carousel-1..5.png", "图文/carousel-1.png ~ 图文/carousel-5.png"],
      ["tiktok/cover.png", "视频/reel-cover.png"],
      ["carousel-1..5.png", "图文/carousel-1.png ~ 图文/carousel-5.png"],
    ],
  },
  zhihu: {
    assets: [
      ["fig-1.png", "图文/fig-1.png"],
      ["fig-2.png", "图文/fig-2.png"],
      ["fig-3.png", "图文/fig-3.png"],
    ],
    extra: [["zhihu/fig-1..3.png", "图文/fig-1.png ~ 图文/fig-3.png"]],
  },
  youtube: {
    assets: [
      ["short.mp4", "视频/short.mp4"],
      ["long.mp4", "视频/long.mp4"],
      ["thumbnail.png", "视频/thumbnail.png"],
      ["short-cover.png", "视频/short-cover.png"],
    ],
    extra: [],
  },
  shipinhao: {
    assets: [
      ["../douyin/video.mp4", "视频/video.mp4"],
      ["../douyin/cover.png", "视频/cover.png"],
    ],
    extra: [],
    custom: "shipinhao",
  },
  threads: {
    assets: [
      ["../x/card-1-atlas.png", "图文/card-1-atlas.png"],
      ["../x/card-2-machines.png", "图文/card-2-machines.png"],
      ["../x/card-3-journal.png", "图文/card-3-journal.png"],
    ],
    extra: [],
    custom: "threads",
  },
};

const DAYS = [
  {
    folder: "01_D1_12-23_周三_抖音+X",
    label: "D1 · 12-23（周三）",
    platforms: [
      { name: "抖音", cfg: "douyin", src: "douyin", time: "20:00–22:00" },
      { name: "X-Twitter", cfg: "x", src: "x", time: "21:00–23:30（美东上午档）" },
    ],
  },
  {
    folder: "02_D2_12-24_周四_B站+TikTok",
    label: "D2 · 12-24（周四）",
    platforms: [
      { name: "B站", cfg: "bilibili", src: "bilibili", time: "18:00–21:00" },
      { name: "TikTok", cfg: "tiktok", src: "tiktok", time: "20:00–23:00（主攻北美可改 08:00–10:00）" },
    ],
  },
  {
    folder: "03_D3_12-25_周五_微博+Instagram",
    label: "D3 · 12-25（周五）",
    platforms: [
      { name: "微博", cfg: "weibo", src: "weibo", time: "12:00–13:00 或 21:00–23:00" },
      { name: "Instagram", cfg: "instagram", src: "instagram", time: "20:00–23:00（北美可改 08:00–10:00）" },
    ],
  },
  {
    folder: "04_D4_12-26_周六_知乎+YouTube",
    label: "D4 · 12-26（周六）",
    platforms: [
      { name: "知乎", cfg: "zhihu", src: "zhihu", time: "20:00–22:00" },
      { name: "YouTube", cfg: "youtube", src: "youtube", time: "20:00–22:00（北美可改 08:00–10:00）" },
    ],
  },
  {
    folder: "05_D5_12-27_周日_数据好再发_视频号+Threads",
    label: "D5 · 12-27（周日）· 看 D1–D4 数据再决定发不发",
    platforms: [
      { name: "视频号", cfg: "shipinhao", src: "douyin", time: "07:30–09:00 或 20:00–22:00" },
      { name: "Threads", cfg: "threads", src: "x", time: "21:00–23:30" },
    ],
  },
];

/* ---------- 3) 自定义文案（视频号 / Threads） ---------- */
const CUSTOM_COPY = {
  shipinhao: `# 视频号（微信）— 发布文案与步骤（D5 · 12-27 周日 · 看数据再决定）

- 受众：微信熟人与中青年；视频号靠**好友点赞/转发 + 完播**扩散，内容偏「信任、实用、不夸张」。
- 形式：9:16 视频（**复用抖音视频** \`视频/video.mp4\`，61.5s）+ 3:4 封面 \`视频/cover.png\`。
- 链接：微信生态外链受限——**不放网址、不放二维码、不放微信号**；引导走「同名知识库」；如果你有公众号，可另发一篇公众号文章挂链接（可选）。

## 1) 短标题（视频号标题较短，≤16 字左右）

第一次进健身房，先认这 3 台器械

## 2) 正文（直接粘贴）

第一次进健身房，被一排器械罚站十分钟😭 新手先搞懂高位下拉器、腿举机、腿弯举机这 3 台：怎么调、练哪个肌群、先别做什么，一条视频讲清楚，收藏起来下次照着做。

完整内容（40 台器械 + 60 块肌肉 3D 图谱 + 120 个动作 + 免注册训练日志）整理在一个免费健身知识库里：EXERCISE 健身知识库（同名可搜）。

纯分享不是广告；动作要点是个人整理，不是教练/医生；身体不舒服先问医生。

#健身新手 #新手健身 #健身房器械 #第一次去健身房 #先查后练

## 3) 发布步骤（手动，约 2 分钟）

1. 微信 → 发现 → 视频号 → 右上角「发表」→ 从相册选 \`视频/video.mp4\`。
2. 封面选 \`视频/cover.png\`；标题 + 正文粘贴上方；话题逐个确认。
3. 发布后：可转发到朋友圈/群（可选）；24h 记录：播放 / 点赞 / 转发 / 评论 / 主页访问，填回 \`00_发布清单与数据回填.md\`。

## 4) 红线自检

- [x] 无网址、无二维码、无站外联系方式（微信/QQ/手机号/邮箱）。
- [x] 不夸大；含「纯分享不是广告」「不是教练/医生」。
- [x] 未用任何第三方自动化工具发布。
`,
  threads: `# Threads — 发布文案与步骤（D5 · 12-27 周日 · 看数据再决定）

- 受众：英文/中文文字社交用户（X 迁移用户）；算法偏**短文字 + 回复互动**；不堆标签。
- 形式：2 条短文（正文 + 带链接的回复）+ 1–3 张图卡（复用 X 图卡，已放进 \`图文/\`）。
- 链接：放回复里（带 UTM）。

## 1) 正文（第一条，配 \`图文/card-1-atlas.png\`）

> I built a free fitness knowledge base for people who'd rather understand than guess: 60 muscles in a rotatable 3D atlas, 40 machine guides (setup / target muscles / what to skip), 120 exercises, and a training journal with no signup. No paywall, export your data anytime.

## 2) 追问/回复（第二条，放链接）

> If you're setting a 2027 fitness goal and the gym still feels like a maze of machines — start here: ${SITE}/?${utm("threads", "social")}
>
> Not medical advice — if something hurts, ask a doctor or coach.

## 3) 备选短版（只发一条时）

> Built a free alternative to gym guesswork: 60 muscles in 3D, 40 machine guides, 120 exercises, and a no-signup journal. Link in reply. 🧵

## 4) 发布步骤（手动，约 2 分钟）

1. 打开 Threads → 新建 → 粘贴第一条 → 配 \`图文/card-1-atlas.png\` → 发。
2. 自己回复一条，粘贴第二条（含链接）。
3. 24h 记录：浏览 / 点赞 / 回复 / 转发 / 链接点击，填回 \`00_发布清单与数据回填.md\`。

## 5) 红线自检

- [x] 数据真实（60 / 40 / 120 / 免注册 / 导出）；含「free」「not medical advice」。
- [x] 链接只放主站；无二维码、无站外联系方式。
`,
};

/* ---------- 4) 图片/视频素材复制 + 文案重写 ---------- */
function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rewriteCopy(text, platformCfg, src) {
  const cfg = PLATFORM_CFG[platformCfg];
  let out = text;
  // 先替换带目录前缀的引用（如 douyin/video.mp4、x/card-1-atlas.png）
  for (const [from, to] of cfg.assets) {
    const base = path.basename(from);
    out = out.replaceAll(`${src}/${base}`, to);
  }
  // 再替换裸文件名（仅当前面不是 `/`，避免把 图文/xxx 又加一层）
  for (const [from, to] of cfg.assets) {
    const base = path.basename(from);
    out = out.replace(new RegExp(`(?<!/)${escRe(base)}`, "g"), to);
  }
  for (const [a, b] of cfg.extra) {
    const re = new RegExp((a.includes("/") ? "" : "(?<!/)") + escRe(a), "g");
    out = out.replace(re, b);
  }
  return out;
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function buildPlatform(day, plat) {
  const cfg = PLATFORM_CFG[plat.cfg];
  const dir = path.join(DESKTOP, day.folder, plat.name);
  ensureDir(path.join(dir, "图文"));
  ensureDir(path.join(dir, "视频"));
  fs.rmSync(path.join(dir, "图文"), { recursive: true, force: true });
  fs.rmSync(path.join(dir, "视频"), { recursive: true, force: true });
  ensureDir(path.join(dir, "图文"));
  ensureDir(path.join(dir, "视频"));

  for (const [from, to] of cfg.assets) {
    const srcPath = path.resolve(SRC, plat.src, from);
    const dstPath = path.join(dir, to);
    ensureDir(path.dirname(dstPath));
    if (!fs.existsSync(srcPath)) throw new Error(`素材缺失：${srcPath}`);
    fs.copyFileSync(srcPath, dstPath);
  }

  let md;
  if (cfg.custom) {
    md = CUSTOM_COPY[cfg.custom];
  } else {
    const raw = fs.readFileSync(path.join(SRC, plat.src, "copy.md"), "utf8");
    md = rewriteCopy(raw, plat.cfg, plat.src);
  }
  // 在 H1 后插入本包说明
  const lines = md.split(/\r?\n/);
  const h1 = lines.findIndex((l) => l.startsWith("# "));
  const header = [
    `> 📅 ${day.label} ｜ 建议发布时段：${plat.time}`,
    `> 素材都在本文件夹的 \`图文/\`、\`视频/\` 里 ｜ 发完后，把帖子链接和 24h 数据填进桌面 \`00_发布清单与数据回填.md\`。`,
    `> 本文没有写到的注意事项，以 \`00_合规红线.md\` 为准。`,
    "",
  ];
  if (h1 >= 0) lines.splice(h1 + 1, 0, "", ...header);
  else lines.unshift(...header);
  fs.writeFileSync(path.join(dir, "文案.md"), lines.join("\n"), "utf8");
  return dir;
}

/* ---------- 5) 顶层说明文件 ---------- */
function topDocs() {
  const scheduleRows = [
    ["D1", "12-23 周三", "抖音（视频）", "20:00–22:00", "`01_D1_12-23_周三_抖音+X/抖音/`"],
    ["D1", "12-23 周三", "X / Twitter（图文 thread）", "21:00–23:30", "`01_D1_12-23_周三_抖音+X/X-Twitter/`"],
    ["D2", "12-24 周四", "B站（视频）", "18:00–21:00", "`02_D2_12-24_周四_B站+TikTok/B站/`"],
    ["D2", "12-24 周四", "TikTok（视频）", "20:00–23:00", "`02_D2_12-24_周四_B站+TikTok/TikTok/`"],
    ["D3", "12-25 周五", "微博（图文）", "12:00–13:00 或 21:00–23:00", "`03_D3_12-25_周五_微博+Instagram/微博/`"],
    ["D3", "12-25 周五", "Instagram（轮播 + Reel）", "20:00–23:00", "`03_D3_12-25_周五_微博+Instagram/Instagram/`"],
    ["D4", "12-26 周六", "知乎（回答）", "20:00–22:00", "`04_D4_12-26_周六_知乎+YouTube/知乎/`"],
    ["D4", "12-26 周六", "YouTube（Shorts + Long）", "20:00–22:00", "`04_D4_12-26_周六_知乎+YouTube/YouTube/`"],
    ["D5", "12-27 周日", "视频号（视频，复用抖音）", "07:30–09:00 或 20:00–22:00", "`05_D5_12-27_周日_数据好再发_视频号+Threads/视频号/`"],
    ["D5", "12-27 周日", "Threads（图文，复用 X）", "21:00–23:30", "`05_D5_12-27_周日_数据好再发_视频号+Threads/Threads/`"],
  ]
    .map((r) => `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} | ${r[4]} |`)
    .join("\n");

  const readme = `# EXERCISE 多平台推广 · 发布包（D1–D7）

> 生成时间：2026-12-22 ｜ 面向：抖音、X、TikTok、YouTube、Instagram、B站、微博、知乎（D5 可选：视频号、Threads）
> 小红书已按你的决定放弃（账号被处罚，不再使用）。本包只做**手动发布**：打开对应文件夹 → 看 \`文案.md\` → 复制文案 → 上传 \`图文/\` 或 \`视频/\` 里的文件。

## 一、这个文件夹怎么用

\`\`\`
EXERCISE多平台推广/
├─ 00_先看这里.md            ← 你现在读的这份
├─ 00_发布清单与数据回填.md   ← 发完打勾 + 填链接 + 24h 数据（发回给我）
├─ 00_合规红线.md            ← 各平台链接规则/通用红线/被限流怎么办
├─ 01_D1_12-23_周三_抖音+X/
│  ├─ 抖音/   文案.md + 视频/video.mp4 + 视频/cover.png
│  └─ X-Twitter/ 文案.md + 图文/card-1..3.png
├─ 02_D2_12-24_周四_B站+TikTok/
├─ 03_D3_12-25_周五_微博+Instagram/
├─ 04_D4_12-26_周六_知乎+YouTube/
├─ 05_D5_12-27_周日_数据好再发_视频号+Threads/
└─ 06_D6-D7_复盘/复盘模板.md
\`\`\`

**每条内容 3 步走**：① 打开当天的 \`<平台>/\` 文件夹，读 \`文案.md\`（标题/正文/话题/置顶评论/步骤都在里面）；② 复制文案，按 \`文案.md\` 的「发布步骤」上传 \`图文/\` 或 \`视频/\` 里的文件；③ 发完在 \`00_发布清单与数据回填.md\` 里打勾、贴链接、24h 后填数据。

## 二、时间表（D1→D5，每天 2 个平台；D5 看数据再定）

| 日 | 日期 | 平台（形式） | 建议时段（北京时间） | 文件夹 |
|---|---|---|---|---|
${scheduleRows}

> 时段是经验建议，不必死守；按你方便的时间发即可（同一平台固定一个时段更好）。
> D5（视频号 + Threads）先看 D1–D4 数据：有 1 条互动明显好再补发；反应平平就跳过，改做 D7 复盘。

## 三、链接与 UTM（带参数才知道哪条内容带来访问）

站内已支持 \`utm_source / utm_medium / utm_campaign\` 并写入匿名统计（\`page_view\` 等）。\`文案.md\` 里能放链接的地方**已经换成带 UTM 的链接**，直接复制即可：

| 平台 | 链接 |
|---|---|
| X（第 5 条） | \`${SITE}/?${utm("x", "social")}\` ／ \`${SITE}/promo?${utm("x", "social")}\` |
| YouTube（描述区/置顶评论） | \`${SITE}/?${utm("youtube", "video")}\` |
| B站（简介/置顶评论） | \`${SITE}/?${utm("bilibili", "video")}\` |
| 微博（正文文末） | \`${SITE}/?${utm("weibo", "social")}\` |
| 知乎（文末） | \`${SITE}/?${utm("zhihu", "answer")}\` |
| Instagram（主页 bio） | \`${SITE}/?${utm("instagram", "bio")}\` |
| TikTok（主页 bio） | \`${SITE}/?${utm("tiktok", "bio")}\` |
| Threads（D5，回复里） | \`${SITE}/?${utm("threads", "social")}\` |

**抖音 / 视频号**：不 放链接（文案里已按规则写好；引导走「评论区置顶 / 同名知识库」）。
**IG / TikTok**：链接只能放主页 bio；发哪条前把 bio 换成对应链接（bio 只能放一个）。
**Web 端看归因**：\`${SITE}\` 的匿名统计里按 \`campaign=mp-gym101\` 对比各 \`utm_source\` 的访问/试记。

## 四、发完要回填什么

在 \`00_发布清单与数据回填.md\` 填：帖子链接 + 24h 后的数据（播放/曝光、点赞、收藏、评论/回复、转发、主页或链接点击）。把填好的内容**直接发文字给我**即可（不用拍照），我会汇总进 \`docs/48\` 台账并按数据决定 D7 做什么。

## 五、遇到问题怎么办（先停，再告诉我）

- 发布时提示「内容违规 / 限流 / 需要审核」或收到平台警告：**立刻停发这一条**，截图提示，不要反复重试、不要换号重发；告诉我，我按 \`00_合规红线.md\` 的流程处理。
- 链接打不开 / 文案里的链接失效：先别发，告诉我。
- 某个平台没有你预期的入口（例如某个 App 找不到某功能）：发截图，我改步骤。

## 六、素材来源与声明

- 实拍图：Pexels（Pexels License，可商用、免署名）；自绘卡片 + 站内真实页面截图（深色/浅色主题）。
- 内容口径：只写站内真实有的功能（60 块肌肉 3D 图谱 / 40 台器械 / 120 个动作 / 200 条食物 + 20 组餐食 / 免注册训练日志 / 可选登录同步 / 导出 JSON / 免费）；含「纯分享不是广告」「不是教练/医生」「身体不适先问医生」。
- 本包不包含任何第三方自动化发布/浏览工具的内容；全部手动发布。
`;

  const checklist = `# 发布清单与数据回填（D1–D7）

> 用法：每发完一条 → 打勾 + 贴帖子链接；发完 24 小时后填右侧数据；全部发完（或 D6）把这份表的内容直接发文字给我。

## A. 发布进度

| 日 | 平台 | 形式/素材 | 已发布 | 帖子链接 | 发布时间 | 备注 |
|---|---|---|---|---|---|---|
| D1 12-23 | 抖音 | 视频 61.5s + 封面 | [ ] | | | |
| D1 12-23 | X | 5 条 thread + 3 图 | [ ] | | | 第 5 条带链接 |
| D2 12-24 | B站 | 视频 71.5s + 封面 | [ ] | | | 简介/评论带链接 |
| D2 12-24 | TikTok | 视频 41.6s + 封面 | [ ] | | | bio 放 tiktok 链接 |
| D3 12-25 | 微博 | 4 图 + 短文 | [ ] | | | 文末带链接 |
| D3 12-25 | Instagram | 5 图轮播 + Reel | [ ] | | | bio 换成 instagram 链接 |
| D4 12-26 | 知乎 | 回答 + 3 图 | [ ] | | | 文末带链接 |
| D4 12-26 | YouTube | Shorts 53.7s + Long 83.6s | [ ] | | | 描述区带链接 |
| D5 12-27 | 视频号 | 复用抖音视频 | [ ] | | | 看数据再决定 |
| D5 12-27 | Threads | 2 条短文 + 1–3 图 | [ ] | | | 看数据再决定 |

## B. 24h 数据（发完 24 小时填；没有的项写「—」）

| 平台 | 曝光/播放 | 完播率 | 点赞 | 收藏 | 评论/回复 | 转发 | 主页/链接点击 | 备注（限流/审核/异常） |
|---|---|---|---|---|---|---|---|---|
| 抖音 | | — | | | | | | |
| X | | — | | | | | | |
| B站 | | | | | | | | |
| TikTok | | | | | | | | |
| 微博 | | — | | | | | | |
| Instagram | | | | | | | | |
| 知乎 | | — | | | | | | |
| YouTube | | | | | | | | |
| 视频号 | | | | | | | | |
| Threads | | — | | | | | | |

## C. 回填示例（照这个格式发我就行）

\`\`\`
D1 抖音：播放 1200，点赞 30，收藏 12，评论 5，主页点击 20；链接 https://v.douyin.com/xxxxx/ ；无异常
D1 X：曝光 900，点赞 18，转帖 4，链接点击 6；链接 https://x.com/xxx/status/xxxx ；无异常
\`\`\`

## D. 需要告诉我的异常（有就写，没有写「无」）

- 哪条被限流/提示违规/需要审核：
- 哪个平台发布入口和我写的不一样：
- 链接/UTM 是否有问题：
`;

  const compliance = `# 合规红线（发之前扫一眼）

## 1) 各平台链接规则（本包已按此写好文案）

| 平台 | 能不能放主站链接 | 怎么放 | 不要做 |
|---|---|---|---|
| 抖音 | ❌ 不放 | 评论区置顶说「在哪查」+ 主页/同名引导 | 视频/封面/文案/评论放网址、二维码、微信/QQ/手机号；「加微信」「私信发链接」类硬导流 |
| 视频号（微信） | ❌ 不放 | 只说「同名知识库」；有公众号可另发文章挂链接 | 放外链、二维码、微信号 |
| X / Twitter | ✅ 可放 | 第 5 条带 UTM 链接 | 二维码；一条里堆多个链接 |
| YouTube | ✅ 可放 | 描述区 + 置顶评论（UTM） | 二维码；描述里堆无关链接 |
| B站 | ⚠️ 简介可放 | 简介 + 评论区置顶（UTM） | 视频画面/封面放二维码；简介堆链接 |
| 微博 | ✅ 可放 | 正文文末（UTM）；被吞就放评论区 | 二维码、站外联系方式 |
| 知乎 | ✅ 可放 | 文末「工具」段（UTM） | 二维码；软文式夸大 |
| Instagram / TikTok | ⚠️ 只放 bio | 主页 bio 一个链接（UTM） | 文案里贴 URL（不可点且可能限流）；二维码 |

## 2) 通用红线（所有平台）

- **只写站里真实有的**：60 块肌肉 3D 图谱 / 40 台器械 / 120 个动作 / 200 条食物 + 20 组餐食 / 免注册训练日志 / 可选登录同步 / 导出 JSON / 免费。不写「最好、第一、治愈、包瘦」；不编用户数/评价/案例。
- **每条都带口径**：「纯分享不是广告」「动作要点是个人整理，不是教练/医生」「身体不适或有伤病先问医生」。
- **图片只用**：Pexels 授权实拍（可商用免署名）+ 自绘卡片 + 站内截图；无二维码、无 AI 生成人脸、无水印、无平台 logo 恶搞。
- **热点**：只蹭可核实的公共话题（新年 Flag、冬季室内健身、全民健身季等）；**不蹭**灾难/事故/疾病/政治/逝者/未成年人相关热点；不编造热点。
- **不刷量、不群发、不买粉**；不用任何第三方自动化工具（自动浏览/自动发布/脚本点赞关注）——小红书被警告的教训。
- **一稿一平台**：不要把同一套文案/图原样复制到所有平台（本包已按平台区分）。

## 3) 如果被限流 / 提示违规 / 收到警告

1. **立刻停发**这一条，不要反复重试、不要改标题硬重发、不要换号。
2. 截图保存提示/通知；记下平台、时间、具体提示文字。
3. 告诉我（本鱼会对照 docs/47 的处罚复盘流程，判断是内容问题还是账号问题；必要时归档旧稿，不靠换图改词挽救）。
4. 该平台暂停 24h，观察数据；其他平台正常按排期。
5. 平台给出申诉入口时，按官方说明申诉；需要我帮你写申诉说明可以说。
`;

  const retro = `# D6–D7 复盘模板（12-28 ~ 12-29）

> 先把 \`00_发布清单与数据回填.md\` 填完；这里做「看数据 → 下结论 → 定下一轮」。

## 1) 数据一句话

- 最好的一条（平台/形式/数据）：
- 最差的一条（平台/形式/数据）：
- 站内 UTM 看哪条带来访问/试记最多：
- 有没有限流/审核/异常：

## 2) 判断（三选一，按数据）

- [ ] **继续**：某个平台+形式跑出了可复制的数据 → 按同题同形式再做 1–2 条（先别换赛道）。
- [ ] **换形式**：文案有人看但没人点链接 → 换承接（置顶评论/主页/站内钩子），或换标题钩子再试一条。
- [ ] **暂停**：数据普遍冷 → 停更 1 周，只保留最好的那个平台，改做站内优化；不硬发。

## 3) 下一轮（D8 起）想法

- 主题（第 2 弹）：
- 平台优先级：
- 要补的素材：
- 需要本鱼做什么：

## 4) 回传给本鱼

把上面 1–3 节的文字直接发我即可；我会记进 \`docs/48\` 的投放台账并调下一轮计划。
`;

  ensureDir(DESKTOP);
  fs.writeFileSync(path.join(DESKTOP, "00_先看这里.md"), readme, "utf8");
  fs.writeFileSync(path.join(DESKTOP, "00_发布清单与数据回填.md"), checklist, "utf8");
  fs.writeFileSync(path.join(DESKTOP, "00_合规红线.md"), compliance, "utf8");
  ensureDir(path.join(DESKTOP, "06_D6-D7_复盘"));
  fs.writeFileSync(path.join(DESKTOP, "06_D6-D7_复盘", "复盘模板.md"), retro, "utf8");
}

/* ---------- 6) 执行 ---------- */
if (fs.existsSync(DESKTOP)) {
  console.log("桌面文件夹已存在：覆盖生成文件（不删除你自己新增的文件）");
}
ensureDir(DESKTOP);
for (const day of DAYS) {
  for (const plat of day.platforms) {
    const dir = buildPlatform(day, plat);
    console.log(`✓ ${path.relative(DESKTOP, dir)}`);
  }
}
topDocs();
console.log(`\n桌面发布包已生成：${DESKTOP}`);
