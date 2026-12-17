# 小红书渠道：选题库 + 首发 3 篇成稿（M16-1 / M16-2）

> 所属：阶段四 · M16 自媒体宣发（小红书 · 自助推广）
> 状态：M16-1 ✅ / M16-2 ✅（2026-12-15）；M16-3 账号人设、M16-4 发布、M16-5 归因、M16-6 复盘待用户账号与埋点。
> 发布方式：**C 半自动**（2026-12-15 用户拍板）——本文件给出可直接复制的成稿与配图，用户在自己已登录的小红书里点发送。
> 关联：[docs/34-phase4-plan.md](34-phase4-plan.md)（M16 验收与台账）· [docs/35-persona.md](35-persona.md)（定位 / 四条痛点 / 文案口径 / 禁用词）· [docs/39-press-kit.md](39-press-kit.md)（品牌口径与通用素材）· [docs/40-domain-candidates.md](40-domain-candidates.md)（域名候选；**2026-12-17 起对外地址 = `https://www.exercise-journal.com`**，旧 `exercise-journal.vercel.app` 仍可访问）。
> 红线：不刷量、不编评价、不批量群发；不写站里没有的功能；不夸大、不编数据；「非医疗建议」永远在场。

---

## 0. 交付物与重跑方式

| 产物 | 位置 | 说明 |
|---|---|---|
| 配图脚本（唯一来源） | `scripts/shoot-xhs.mjs` | Playwright（`channel: msedge`）逐张 `setContent` 截图；不依赖 server；截图从 `public/about/*.png` 读取并内嵌 |
| 配图 15 张（3:4 · 1080×1440） | `public/press/xhs/xhs-{01,02,03}-{1..5}-*.png` | 3 篇 × 5 张；见 §3 每篇的图片清单与顺序 |
| 二维码（M16-5） | 收尾页内嵌（`xhs-0N-5-end.png` 右下角，带 `utm_medium=qr`）· 通用入口 `public/press/qr-site.png` / `qr-promo.png` | `node scripts/gen-qr.mjs` 生成通用入口；收尾页二维码由 `scripts/shoot-xhs.mjs` 现场生成；`XHS_NO_QR=1 npm run shots:xhs` 可重拍无码版（平台若判导流时用） |
| 重跑 | `npm run shots:xhs`（= `gen-qr` + `shoot-xhs`） | 改文案改脚本里的 `cards`；改配色改脚本顶部 `BASE_CSS` |
| 截图来源 | `public/about/{muscles,journal,progress}.png` | 由 `npm run shots:about` 生成；页面改了要先重拍 about 再重拍 xhs，否则图里是旧页面 |
| 短视频脚本（3 条 · 9:16 草稿） | 本文件 §2.4 | 分镜 + 字幕口播 + 时长 + 素材，全部复用现有 15 张图与页面录屏；不新增拍摄 |

配图设计沿用站点视觉：深色舞台 `#0b0b0c` + 橙 `#ff5a1f`（封面 / 收尾），浅色纸面 `#fafaf8` + 橙 `#b33a0c`（知识卡 / 页面卡）；每张底部印站内 URL 与「非医疗建议」。

---

## 1. M16-1 选题库（10 个主选题 + 2 个备选）

选题原则：① 每条都能在站内点开核对；② 不写站里没有的功能（无 AI 定制、无教练、无社区、无付费）；③ 标题 ≤ 20 字（小红书标题上限）；④ 每篇一个主落地页；⑤ 标题中的「第一次」是时间序数，不是「第一品牌」类排名宣称。

| # | 选题（标题草稿，≤20 字） | 对应痛点 | 站内取材（可点开核对） | 落地页（+UTM） | 配图方案（3:4） | 状态 |
|---|---|---|---|---|---|---|
| 01 | 第一次进健身房，先认这 3 台器械 | 不知道器械练哪 | `e-lat-pulldown` 高位下拉器 / `e-leg-press` 腿举机 / `e-leg-curl-machine` 腿弯举机（目标肌群、上机 3 步、安全注意） | `/equipment` `utm_campaign=xhs-01` | 5 图：封面 + 3 张器械卡 + 收尾 | **首发①（已出图）** |
| 02 | 卧推之前，先看懂胸大肌 | 怕做错 / 不知道练哪 | `m-pectoralis-major`（Gray's 42 版字段、3D 定位）+ `bench-press` / `incline-dumbbell-press` / `cable-fly` | `/muscles/pectoralis-major` `utm_campaign=xhs-02` | 5 图：封面 + 真实页面 + 解剖卡 + 动作卡 + 收尾 | **首发②（已出图）** |
| 03 | 练完就忘？3 步记下今天这一笔 | 记不住 / 看不到进步 | `/journal/new`（3 组×8 次×60 kg 录入）、`/journal/progress`（本周 1 次·1.4 吨·3 组、纪录墙 60 kg、12 周频率）、深蹲演示记录 | `/journal/new` `utm_campaign=xhs-03` | 5 图：封面 + 真实页面 + 容量卡 + 进度页 + 收尾 | **首发③（已出图）** |
| 04 | 深蹲从 50 到 60 kg，进步怎么算 | 看不到进步 | `back-squat` 杠铃深蹲 + 3 次记录 50/55/60 kg（1.2/1.32/1.44 吨）+ `/journal/progress` 总容量与本周回顾 | `/journal/progress` `utm_campaign=xhs-04` | 5 图：封面 + 容量公式卡 + 真实进度截图 + 本周回顾说明 + 收尾 | 备稿（待排期） |
| 05 | 高位下拉容易做错的 3 个地方 | 怕做错 | `lat-pulldown` 的安全注意（拉到颈后 / 回程配重片砸落 / 后仰 >15°）与调节 3 步 | `/equipment/lat-pulldown` `utm_campaign=xhs-05` | 4 图：封面 + 3 个「先别做」卡 + 器械页截图 + 收尾 | 备稿（待排期） |
| 06 | 3 台练腿器械，到底各练哪 | 不知道器械练哪 | `leg-press` 股四头肌·臀大肌 / `leg-extension-machine` 股四头肌三束 / `leg-curl-machine` 股二头肌·半腱肌·半膜肌 | `/equipment` `utm_campaign=xhs-06` | 6 图：封面 + 3 台器械对比卡 + 页面截图 + 收尾 | 备稿（待排期） |
| 07 | 卧推、上斜、夹胸，区别在哪 | 不知道练哪 / 怕做错 | `bench-press` / `incline-dumbbell-press` / `cable-fly` 的难度、主练/协同、要领 | `/exercises` `utm_campaign=xhs-07` | 5 图：封面 + 3 动作对比卡 + 收尾 | 备稿（待排期） |
| 08 | 60 块肌肉，点哪块看哪块 | 不知道练哪 | `/muscles` 3D 图谱（60 块浅层肌肉、228,957 三角面、可旋转/缩放/点选） | `/muscles` `utm_campaign=xhs-08` | 4 图：封面 + 3D 截图 + 肌肉详情卡（胸大肌字段）+ 收尾 | 备稿（待排期） |
| 09 | 器械「练哪」为什么有时留空 | 怕被糊弄 / 信任 | 18 台无目标肌群的器械在详情页标「通用载荷」并说明原因（"杠铃标成『练胸』是错的，所以这里留空"）；22 台有目标肌群；全部标「编辑内容」 | `/equipment` `utm_campaign=xhs-09` | 4 图：封面 + 「通用载荷」原文截图 + 22/18 数字卡 + 收尾 | 备稿（待排期） |
| 10 | 先查后练：一个给健身新手的站 | 总述 / 品牌 | `/about`（为什么做）、`/promo`（为什么做它·能做什么·怎么开始）、440 条知识条目 | `/about` `utm_campaign=xhs-10` | 5 图：封面 + 模块速览 + 3D 图 + 用途说明 + 收尾 | 备稿（待排期） |
| 备选 A | 增肌一天 5 顿怎么分 | （补充）饮食模块 | 20 个餐食方案（4 目标 × 5 餐位）、200 种食物（USDA 条目） | `/nutrition` `utm_campaign=xhs-b1` | 5 图：封面 + 餐位表 + 食物卡 + 页面截图 + 收尾 | 备选 |
| 备选 B | 器械旁边的「编辑内容」是什么意思 | 信任 | `/disclaimer`（三种出处：USDA / 待校对 / 编辑内容）+ 页内角标 | `/disclaimer` `utm_campaign=xhs-b2` | 4 图：封面 + 三种出处卡 + 角标截图 + 收尾 | 备选 |

排期建议（M16-4，首周 3 条隔天一条）：D1 发 01（器械篇，实用、门槛低）→ D3 发 02（肌肉篇，有 3D 记忆点）→ D5 发 03（训练日志，直给行动）。之后每周 2 条从 04–10 里按数据挑；连续两周无起色换选题方向，不加量。

---

## 2. 三篇成稿（M16-2 · 可直接复制）

> 发布格式：标题 + 正文 + 图片（按「配图顺序」上传）+ 话题标签；**小红书正文里不能点外链**，所以每篇的站内链接放**评论区第一条**（第一张图和最后一张图里也印了地址，双保险）；链接带 UTM，供 M16-5 归因。
> 正文里的空行与 emoji 是给手机阅读留的节奏，复制时保留即可。

### 2.1 第 1 篇 · 器械篇（xhs-01）

- **标题**（17 字）：`第一次进健身房，先认这 3 台器械`
- **配图顺序**：`xhs-01-1-cover.png` → `xhs-01-2-lat-pulldown.png` → `xhs-01-3-leg-press.png` → `xhs-01-4-leg-curl.png` → `xhs-01-5-end.png`（首图用封面，3:4 全屏）
- **评论区第一条（带 UTM）**：
  `完整 40 台器械（免注册、手机可用）→ https://www.exercise-journal.com/equipment?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-01`
- **话题标签**：`#健身新手 #健身房器械 #新手健身 #力量训练 #先查后练`（5 个，正文末尾）

**正文（复制从这里到标签）**：

```text
第一次进健身房，面对一排器械真的会发怵😵

其实新手不用全都搞懂，先把常碰到的 3 台认下来：

🟠 高位下拉器 → 背阔肌 + 肱二头肌
上机 3 步：腿垫压稳大腿 / 握距略宽于肩、正握、手腕中立 / 起始手臂伸直但肩胛不上提
先别做：拉到颈后；后仰超过 15° 用腰发力

🟠 腿举机 → 股四头肌 + 臀大肌
上机 3 步：靠背调到手柄好够的位置 / 双脚与肩同宽踩踏板中部，脚尖略外展 / 确认安全卡杆在起始位
先别做：膝盖锁死；下放过深让腰部离开靠背

🟠 腿弯举机 → 股二头肌、半腱肌、半膜肌
上机 3 步：膝关节对准转轴 / 踝垫压在小腿跟上方、别压跟腱 / 髋部贴紧垫面、别抬臀
先别做：下放太快（离心控制 2 秒以上）；腰部塌成反弓

这几张卡的字段都来自站内器械页：40 台器械，每台都有调节步骤和安全注意；有明确目标肌群的 22 台会标出来，其余 18 台如实标「通用载荷」，不硬塞。器械内容统一标「编辑内容」角标，不假装是场馆手册。

完整 40 台器械 → 链接放评论区（图里也印了地址）
非医疗建议，身体不适请先问医生。

#健身新手 #健身房器械 #新手健身 #力量训练 #先查后练
```

### 2.2 第 2 篇 · 肌肉篇（xhs-02）

- **标题**（11 字）：`卧推之前，先看懂胸大肌`
- **配图顺序**：`xhs-02-1-cover.png` → `xhs-02-2-page.png` → `xhs-02-3-anatomy.png` → `xhs-02-4-actions.png` → `xhs-02-5-end.png`
- **评论区第一条（带 UTM）**：
  `胸大肌详情页（3D 定位 + 起止点 + 关联动作，免注册）→ https://www.exercise-journal.com/muscles/pectoralis-major?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-02`
- **话题标签**：`#胸大肌 #卧推 #健身解剖 #新手健身 #健身知识 #先查后练`（6 个）

**正文（复制从这里到标签）**：

```text
卧推练胸，但胸大肌到底在哪、干嘛用的？先看懂再推，动作会踏实很多💪

🟠 胸大肌小档案（来源：Gray's Anatomy 第 42 版）
· 起点：锁骨内侧半、胸骨前面及第 1–6 肋软骨、腹直肌鞘前层
· 止点：肱骨大结节嵴（结节间沟外侧唇）
· 神经支配：胸内、外侧神经（C5–T1）
· 功能：使肱骨内收与内旋；水平内收——把手臂从身体两侧拉回胸前

🟠 三个都练胸、但侧重不同：
· 杠铃卧推（中级）：主练胸大肌；肩胛后缩下沉，眼睛在杠铃正下方，下放至胸部轻触
· 上斜哑铃卧推（初级）：主练胸大肌、三角肌；靠背 30–45°，角度越大越偏肩
· 龙门架夹胸（初级）：主练胸大肌；滑轮高于肩，双臂画弧在胸前合拢，肘部保持微屈固定

站内 60 块肌肉都有 3D 图谱，胸大肌会高亮，可以转着看它在身体上的位置；关联动作能直接点进动作页。

肌肉详情页 → 链接放评论区（图里也印了地址）
非医疗建议。

#胸大肌 #卧推 #健身解剖 #新手健身 #健身知识 #先查后练
```

### 2.3 第 3 篇 · 训练日志篇（xhs-03）

- **标题**（15 字）：`练完就忘？3 步记下今天这一笔`
- **配图顺序**：`xhs-03-1-cover.png` → `xhs-03-2-journal-page.png` → `xhs-03-3-volume.png` → `xhs-03-4-progress-page.png` → `xhs-03-5-end.png`
- **评论区第一条（带 UTM）**：
  `免注册记第一笔（打开就能用，手机可用）→ https://www.exercise-journal.com/journal/new?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-03`
- **话题标签**：`#健身记录 #训练日志 #健身打卡 #新手健身 #力量训练 #先查后练`（6 个）

**正文（复制从这里到标签）**：

```text
练完一身汗，回家只记得「今天练了腿」？下周再练，根本不记得上次蹲了多少😮‍💨

用这个思路记，3 步就够：

1️⃣ 选动作、填重量和次数
比如杠铃深蹲：3 组 × 8 次 × 60 kg；点「+ 复制上一组」，两下就填完

2️⃣ 总容量自动算
总容量 = 次数 × 重量：3 × 8 × 60 = 1,440 kg（1.44 吨）
50 → 55 → 60 kg 的 3 次记录：1.2 吨 → 1.32 吨 → 1.44 吨，合计约 4.0 吨
同样 3 组 × 8 次，重量从 50 涨到 60，训练量就涨了 20%

3️⃣ 进度页看变化
按动作看进度 / 本周回顾 / 纪录墙 / 最近 12 周训练频率，全部来自你记的组次，不是估算

重点是：不用注册、打开就能记，数据存在本机；登录只是换设备同步的可选项；/journal/data 可以导出 JSON。图里的记录是站内演示记录，示例数据不计入统计，也不是真实用户数据。

免注册记第一笔 → 链接放评论区（图里也印了地址）
非医疗建议。

#健身记录 #训练日志 #健身打卡 #新手健身 #力量训练 #先查后练
```

### 2.4 3 条 9:16 短视频脚本草稿（不新增拍摄，素材复用）

> 规格：1080×1920（9:16），15–25 秒；画面素材全部来自 15 张配图（静图 + 轻推拉/切换）或站内页面录屏（`/journal/new`、`/journal/progress`、`/muscles/pectoralis-major` 的 3D 模型旋转段）；剪映/必剪即可拼。字幕放安全区（上下各留 15%），BGM 用轻鼓点，不加花字贴纸、不加"震惊"式音效。口播可真人念，也可不配口播只上字幕。

**视频 A · 器械篇（约 20s）**

| 时间 | 画面 | 字幕 / 口播 |
|---|---|---|
| 0–3s | `xhs-01-1-cover.png`，1.0→1.08 慢推 | 第一次进健身房，先认这 3 台器械 |
| 3–8s | `xhs-01-2-lat-pulldown.png` | 高位下拉器练背阔肌；握距略宽于肩，别拉到颈后 |
| 8–13s | `xhs-01-3-leg-press.png` | 腿举机练股四头肌、臀大肌；膝盖别锁死，下放别过深 |
| 13–17s | `xhs-01-4-leg-curl.png` | 腿弯举机练腘绳肌；下放控制 2 秒以上 |
| 17–20s | `xhs-01-5-end.png` | 40 台器械都写了怎么调、先别做什么；完整页面在评论区 |

**视频 B · 肌肉篇（约 22s）**

| 时间 | 画面 | 字幕 / 口播 |
|---|---|---|
| 0–3s | `xhs-02-1-cover.png`，慢推 | 卧推之前，先看懂胸大肌 |
| 3–10s | 录屏：`/muscles/pectoralis-major` 3D 模型旋转 2 圈（或 `xhs-02-2-page.png` 上叠加模型旋转段） | 60 块肌肉都能在 3D 图谱里转着看，点哪块看哪块 |
| 10–15s | `xhs-02-3-anatomy.png` | 起点、止点、神经支配、功能，全部有出处 |
| 15–19s | `xhs-02-4-actions.png` | 下面接着 3 个关联动作：卧推、上斜卧推、龙门架夹胸 |
| 19–22s | `xhs-02-5-end.png` | 查得清 → 记得下 → 看得见；链接在评论区 |

**视频 C · 训练日志篇（约 25s）**

| 时间 | 画面 | 字幕 / 口播 |
|---|---|---|
| 0–3s | `xhs-03-1-cover.png`，慢推 | 练完就忘？3 步记下今天这一笔 |
| 3–9s | 录屏：`/journal/new` 选动作、填 8 次 60 kg、点「+ 复制上一组」 | 不用注册、打开就能记；选动作、填重量次数，点复制上一组，两下填完 3 组 |
| 9–14s | `xhs-03-3-volume.png` | 总容量自动算：3 × 8 × 60 = 1,440 kg；50→60 kg，训练量就涨了 20% |
| 14–21s | 录屏：`/journal/progress` 按动作进度、本周回顾 | 进度页看本周 vs 上次，涨没涨一眼看见 |
| 21–25s | `xhs-03-5-end.png` | 数据存在本机，登录只是可选同步；链接在评论区 |

配文与话题直接复用对应篇的正文与标签；评论区首条用对应 `utm_campaign=xhs-01|02|03` 的链接（§4.2）。

---

## 3. 事实与红线核对（发布前逐条核）

### 3.1 数字与说法 → 站内依据

| 文案里的说法 | 站内依据 | 核对方式 |
|---|---|---|
| 440 条知识条目 | 40 器械 + 60 肌肉 + 120 动作 + 200 食物 + 20 餐食 = 440 | `src/data/mock/*.ts` 计数；`npm run check:data` 全绿 |
| 60 块肌肉 · 3D 图谱 · 228,957 三角面 | 肌肉页 3D 面板「60 块肌肉 · 228,957 三角面」「60 块浅层肌肉」；模型来源 Z-Anatomy（CC BY-SA 4.0） | `public/about/muscles.png`、`src/app/muscles/[slug]` |
| 40 台器械，22 台标目标肌群 / 18 台通用载荷 | `equipment.ts`：`targetMuscleIds` 非空 22 条、空 18 条；空值详情页显示「通用载荷」说明（"杠铃标成『练胸』是错的，所以这里留空而不是硬塞一个"） | `src/data/mock/equipment.ts`、`src/app/equipment/[slug]/page.tsx:165-169` |
| 120 个动作 | `exercises.ts` 120 条（`id: "x-…`）；`primaryMuscleIds` 全部非空 | `src/data/mock/exercises.ts` |
| 器械与动作要领标「编辑内容」角标 | equipment `usage.verified=false` × 40；exercises `data.verified=false` × 120；详情页渲染「编辑内容」角标与说明 | `src/app/equipment/[slug]/page.tsx:113-120`、`src/app/exercises/[slug]/page.tsx:98-100,123-126` |
| 胸大肌：起止点 / 神经支配 / 功能 / Gray's 42 版 | `muscles.ts` 的 pectoralis-major 条目；`anatomy: "gray"` | `src/data/mock/muscles.ts:119-139`、`public/about/muscles.png`（ANATOMY VERIFIED） |
| 3 个动作的主练/协同/难度/要领 | `bench-press`（中级；主 胸大肌；协同 肱三头肌、三角肌）、`incline-dumbbell-press`（初级；主 胸大肌、三角肌；协同 肱三头肌）、`cable-fly`（初级；主 胸大肌；协同 三角肌） | `src/data/mock/exercises.ts` |
| 3 组 × 8 次 × 60 kg = 1,440 kg；1.2 / 1.32 / 1.44 吨；合计 3.96 ≈ 4.0 吨 | `scripts/shoot-about.mjs` 写入的 3 次深蹲记录（第 -13/-6/0 天，50/55/60 kg，各 3×8）；`/journal/progress` 显示「4.0 吨」「1.4 吨」、纪录墙 60 kg | `public/about/progress.png`、`public/about/journal.png` |
| 50 → 60 kg 训练量涨 20% | (60−50)/50 = 20%；1.44/1.2 = 1.2 | 算术核对 |
| 演示记录 / 示例数据不计入 / 不是真实用户数据 | 进度页副标题「示例数据不计入」；`/journal/new` 页脚说明；about 截图是脚本在本地写入的真实录入流程，非真实用户 | 同上；`docs/39-press-kit.md` 的诚实声明口径 |
| 不用注册 · 数据存在本机 · 登录只是换设备同步的可选项 · `/journal/data` 导出 JSON | 日志本机模式（不弹登录墙）；登录页为可选；`/journal/data` 存在（`ROUTES.journalData`） | 代码与 `tests/e2e` 的免注册路径用例 |

### 3.2 红线自检

- [x] **不写站里没有的功能**：没有「AI 定制计划」「真人教练」「社区」「付费课」；只说已存在的器械/肌肉/动作/日志/进度/导出。
- [x] **不编数据**：所有数字来自站内数据或脚本写入的演示记录；演示记录在正文与图内都标注「演示记录」「示例数据不计入」「不是真实用户数据」。
- [x] **不用极限词/排名宣称**：本批文案没有把「最 / 第一 / 权威 / 保证 / 治愈 / 神器 / 必备」用作功效或排名宣称；「第一次进健身房」是时间序数。选题标题也避开了「最常见」这类写法。
- [x] **不编用户数、评价、案例**：没有任何「已有 X 人使用」「好评如潮」；无虚构聊天记录/对比图。
- [x] **不冒充教练/医生/机构**：内容定位是「健身知识学习与训练参考」；器械/动作标「编辑内容」，解剖标来源；每篇正文与每张图都带「非医疗建议」。
- [x] **不露个人身份**：文案不出现个人昵称、学校、公司、真人照片；账号保持工具号口径（见 §5）。
- [x] **每篇带站内链接**：评论区第一条 + 图内 URL 双保险；链接带 UTM（`utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-0N`）。
- [x] **不刷量、不批量群发**：C 半自动；一条一条由用户点发送；发布后只做自然回收，不买量。

---

## 4. 发布与归因（M16-4 / M16-5 草案）

### 4.1 发布台账模板（粘贴到 docs/34 或另建表）

| 笔记 | 选题 | 计划（相对首条） | 实际发布时间 | 笔记链接 | 24h 阅读/点赞/收藏/评论/关注 | 72h | 7d | 备注 |
|---|---|---|---|---|---|---|---|---|
| xhs-01 | 器械篇 | 首条 | **2026-12-17 16:14** | `https://www.xiaohongshu.com/explore/6b2399cd000000002a004e7e`（xsec_token `ABwcIyZqs6gALEBhC-Xk6M9khcl9IaDW9ZDW3qlhKFB_U=`） | 待 24h 回填 | 待填 | 待填 | 首图 `xhs-01-1-cover.png`；已发评论区首条（见 §4.3） |
| xhs-02 | 肌肉篇 | 待用户定 | 待填 | 待填 | 待填 | 待填 | 待填 | 首图 `xhs-02-1-cover.png` |
| xhs-03 | 训练日志篇 | 待用户定 | 待填 | 待填 | 待填 | 待填 | 待填 | 首图 `xhs-03-1-cover.png` |

> **发布实录（§4.3）**：xhs-01 由本鱼通过已接入的 `xiaohongshu` MCP + 自写发布脚本在创作者平台发布（用户扫码登录授权，非第三方代发）；笔记 id `6b2399cd000000002a004e7e`，账号「青椒炒蛋」（小红书号 4179627692）。

- **节奏放慢（2026-12-15 用户要求）**：不设 D1/D3/D5 固定日期，不催；由用户按方便决定，建议每条之间至少隔 2–3 天，发一条先看一条的数据（阅读/收藏/评论/是否有人问链接）再决定下一条。
- 建议发布时段：19:00–22:00；同一账号一天只发 1 条。
- 发布后 24h 先在评论区置顶补充一句（如「更新：有人问腿举机下放多深——到大腿跟踏板平行前一点，别让腰离开靠背」），引导互动；不编造评论。
- 7 天后复盘：哪篇带来主页访问/试记，决定 04–10 的下一批选题；连续两周无起色换方向（形式/选题/首图），不加量。

### 4.2 归因参数（配合 M15-1 埋点）

| 笔记 | 落地页 | 完整链接（评论区） | campaign |
|---|---|---|---|
| xhs-01 | `/equipment` | `https://www.exercise-journal.com/equipment?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-01` | `xhs-01` |
| xhs-02 | `/muscles/pectoralis-major` | `https://www.exercise-journal.com/muscles/pectoralis-major?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-02` | `xhs-02` |
| xhs-03 | `/journal/new` | `https://www.exercise-journal.com/journal/new?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-03` | `xhs-03` |

- M15-1 埋点**已接入**（`/api/track` → Supabase `analytics_events`，2026-12-17 随域名版上线，详见 [docs/42-analytics.md](42-analytics.md)）：归因口径 = 笔记数据（阅读/点赞/收藏/评论/主页访问）+ `utm_source=xiaohongshu` / `utm_campaign=xhs-0N` 带来的访问与试记一笔事件（落地页 `/equipment`、`/muscles/...`、`/journal/new`）；`node scripts/analytics-report.mjs --days 7` 可看汇总。
- UTM 不改变页面行为；`utm_*` 参数仅用于统计，落地页正常展示。
- **二维码（2026-12-17 域名生效后已补，M16-5）**：三篇收尾页（`xhs-0N-5-end.png`）右下角各有一个二维码，指向该篇落地页并带 `utm_source=xiaohongshu&utm_medium=qr&utm_campaign=xhs-0N`（扫码归因与评论区链接合并统计）；通用入口图 `public/press/qr-site.png`（首页）与 `qr-promo.png`（/promo）供海报/朋友圈用（`npm run shots:qr`）。**合规提示**：小红书对图片内二维码/站外导流较敏感；若笔记被提示限流或判导流，用 `XHS_NO_QR=1 npm run shots:xhs` 重拍无码版，只保留评论区链接与图内 URL 文字（两者仍满足「每篇带链接」验收）。

### 4.3 发布实录（2026-12-17）

- **接入方式**：本机 `xiaohongshu` MCP（stdio，`mcp-runtime/xiaohongshu-kit/xhs_publish.py` + Playwright 独立浏览器 profile），用户在自己手机扫码登录（`cookies.json` 已保存，账号「青椒炒蛋」）。**不是**第三方代发服务：浏览器在本机跑，登录态由用户扫码给一次。
- **发布流程（实测）**：`xhs_publish.py --note note-d1.json --commit`：打开 `https://creator.xiaohongshu.com/publish/publish?source=official` → JS 点「上传图文」→ `input.upload-input` 一次上传 5 张图 → 等 tiptap 编辑器 → 覆盖标题 + 正文 → 逐个输入 `#话题` 并用 JS 点联想框里精确匹配的 `.item` → 按 `xhs-publish-btn` 宿主矩形坐标点击「发布」（该按钮是封闭 shadow DOM，选择器点不到，实测坐标 `(745,856)`）→ URL 出现 `?published=true`。
- **xhs-01 结果**：发布时间 2026-12-17 16:14（平台时间戳 1797495245）；标题「第一次进健身房，先认这 3 台器械」；5 张图（1080×1440，含新域名 URL + 收尾页二维码）；5 个话题（健身新手 / 健身房器械 / 新手健身 / 力量训练 / 先查后练）；正文与 §2.1 一致（平台把 `#话题` 渲染成 `[话题]#` 标记）；`comment_count = 1`。
- **评论区首条**（已发，`post_comment` 返回「评论发表成功」）：`完整 40 台器械（免注册、手机可用）→ https://www.exercise-journal.com/equipment?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-01`
- **打开方式**：`https://www.xiaohongshu.com/explore/6b2399cd000000002a004e7e?xsec_token=ABwcIyZqs6gALEBhC-Xk6M9khcl9IaDW9ZDW3qlhKFB_U=`（xsec_token 有有效期，过期后从主页/搜索进）。
- **后续**：xhs-02（肌肉篇）与 xhs-03（训练日志篇）稿子、配图、二维码都已备好（§2.2、§2.3），节奏由用户定；发之前只需本鱼跑同一脚本（`note-d2.json`/`note-d3.json` 待生成），发完立刻回填上表并在评论区贴对应链接。

---

## 5. M16-3 账号与人设（账号已提供：2026-12-17 扫码登录「青椒炒蛋」；主页设置待确认）

- **昵称建议**：`EXERCISE 先查后练`（若被占用用 `EXERCISE·先查后练` 或 `先查后练 EXERCISE`）。
- **主页简介**（约 68 字）：
  > 给健身新手的「先查后练」工具：查清每台器械、每个动作练哪，再把今天练了什么记下来。查得清、记得下、看得见。免注册。
- **头像**：`public/press/xhs/avatar-1000.png`（1000×1000，深色底 `#0b0b0c` + 橙方块 + `EXERCISE` 字标 + 「先查后练 · 健身知识库」；由 `node scripts/shoot-xhs.mjs` 与 15 张配图一起生成，内容在圆形裁切安全区内）。**背景图**：直接用 `public/press/xhs/xhs-01-1-cover.png`（1080×1440，正好 3:4；**2026-12-17 已换成新域名版**，旧图里的 `exercise-journal.vercel.app` 已被替换；也可用 `public/press/screenshots/01-home-1440.png` 裁）。
- **登录方式（2026-12-17 已落地）**：用户手机扫码登录本机 xiaohongshu MCP 的浏览器会话（账号「青椒炒蛋」）；之后由本鱼通过创作者平台 + 自写脚本发布，**不用第三方代发**。
- **主页设置（待用户确认）**：当前昵称仍是「青椒炒蛋」、简介/头像/背景未改；本鱼可以代为设置（头像 `avatar-1000.png`、简介见上、背景 `xhs-01-1-cover.png`），也可由用户自己设——发布前跟用户确认这一项。
- **账号边界**：不露个人身份、不冒充教练/医生/机构；不写虚构经历；对外只用「先查后练」工具号口吻（不出现个人昵称/学校/公司）。

---

## 6. 待用户参与 / 下一步

> 可照做的逐步清单见 [docs/43-user-checklist.md](43-user-checklist.md)（**域名/DNS/Supabase 已由本鱼接好**；剩下：设主页 → 发 3 条 → 回填台账）。

1. **域名（已完成）**：用户已买 `exercise-journal.com` 并配好 DNS；Vercel 已验证 `www.exercise-journal.com`（Production）+ 根域 308 → www，HTTPS 生效；本鱼已把 `SITE_URL` 默认值切到 `https://www.exercise-journal.com`、Supabase Auth 的 Site URL / Redirect URLs 加新域（旧 vercel.app 保留兼容）、重拍 15 张配图 + 头像 + 6 张分享卡 + about/press 截图，并补上二维码；旧 `exercise-journal.vercel.app` 双域并存。详见 [docs/40-domain-candidates.md](40-domain-candidates.md) §4。
2. **小红书（已接入，2026-12-17）**：用户扫码登录「青椒炒蛋」后，本鱼已发 xhs-01 器械篇（§4.3）并贴评论区链接；xhs-02/03 待用户定节奏后由本鱼发布；主页简介/头像/背景待确认（§5）；数据回填 §4.1。
3. 本鱼已做（不依赖用户）：M15-1 埋点（`/api/track` → Supabase，零外链）、浅色主题全站 a11y 扫描（并入 M15-5）、二维码与含新域名的全部素材重拍；接着做 M15-2 SLO / M15-3 发布回滚 / M15-4 备份恢复 / M15-6 文档交接（见 [docs/37-slo.md](37-slo.md)、[docs/44-ops-handover.md](44-ops-handover.md)），并把 `docs/34` 台账里 M16-3/4/5/6 的状态随发布进度更新。
4. **二维码（已完成）**：收尾页二维码 + 通用入口二维码均已生成；发笔记前看 §4.2 的合规提示（可无码重拍）。

### 变更记录

- 2026-12-15：新建本文档（M16-1 10 选题 + M16-2 3 篇成稿 + 核对表 + 发布/归因草案）；新建 `scripts/shoot-xhs.mjs` 并生成 15 张 3:4 配图到 `public/press/xhs/`；`package.json` 增 `shots:xhs`；删除临时脚本 `scripts/_tmp-dump.mjs`。
- 2026-12-15（上午，用户拍板）：域名只买 `exercise-journal.com`（用户下单）；账号由用户推给本鱼；**发布节奏放慢**（§4.1 改「待用户定」，不设 D1/D3/D5）；二维码等域名下来再做；M15-1 埋点与浅色 a11y 由本鱼先做。
- 2026-12-16：`scripts/shoot-xhs.mjs` 增出账号头像 `public/press/xhs/avatar-1000.png`；`tests/unit/xhs.test.ts` 增头像断言（存在 / 1000×1000 / ≥20KB / 文档有路径）。
- 2026-12-17（域名生效后）：全文 UTM/示例链接切到 `https://www.exercise-journal.com`；重拍 15 张配图（含新域名 URL）与 about 截图；收尾页右下角补二维码（`utm_medium=qr`，`XHS_NO_QR=1` 可关）；新增通用入口二维码 `public/press/qr-site.png` / `qr-promo.png` 与 `scripts/gen-qr.mjs`（`npm run shots:qr`）；`tests/unit/xhs.test.ts` 增二维码与「不得残留 vercel.app」断言。
- 2026-12-17（下午）：接入本机 `xiaohongshu` MCP 并由用户扫码登录；用 `mcp-runtime/xiaohongshu-kit/xhs_publish.py` 发布 **xhs-01 器械篇**（笔记 id `6b2399cd000000002a004e7e`，16:14）并在评论区发首条 UTM 链接；§4.1 台账回填、新增 §4.3 发布实录；原 `publish_content` 工具因创作平台改版失效，记录新选择器/坐标方案。
