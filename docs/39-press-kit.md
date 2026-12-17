# 39 · 传播素材包与命名口径（M12-5 / M12-6）

> 写于 2026-12-14；**2026-12-17 域名切换后全文地址更新**：在线地址 <https://www.exercise-journal.com>（旧 `https://exercise-journal.vercel.app` 仍可访问，双域并存）。
> 本文里的素材全部来自 `npm run build` 后的真实页面，由脚本生成，不靠手工截图；文案可直接贴到渠道，不需要再做图。

## 1. 命名口径（M12-6）

| 场景 | 统一用词 | 说明 / 出现位置 |
|---|---|---|
| 产品名 | `EXERCISE` | 英文词标，全大写；页面左上角、分享卡、manifest `short_name`、README |
| 全称 / 站点 title | `EXERCISE · 健身知识库` | `layout.tsx` 默认标题、`manifest.name`、首页分享卡、README 标题 |
| 页面标题 | `<页面名> · EXERCISE` | `layout.tsx` 的 title template；各页 `title` 只写页面名 |
| 模块名 | `人体肌肉` / `健身器械` / `训练动作` / `健身用餐` / `健身日志` | 导航与 `routes.ts`；**「健身日志」只作 04 模块名**，不再当产品名 |
| 一句话主张 | `先读懂身体，再动。` | 首页 H1、`/promo` H1、`/about`、首页分享卡 |
| 对外地址 | `www.exercise-journal.com` | 只从 `src/lib/site.ts` 的 `SITE_URL` 取（2026-12-17 起默认 `https://www.exercise-journal.com`；根域 308 → www）；分享卡 / sitemap / robots 同源 |
| 图标 | 14px 橙色方块 + EXERCISE 词标 | `public/icons/icon-192.png`、`icon-512.png`、`icon-maskable-512.png`；不再另起一套 logo |

已统一的位置（2026-12-14）：`src/lib/site.ts`、`src/app/layout.tsx`、`src/app/manifest.ts`、`src/app/terms/page.tsx`（「原型」→「健身知识库」）、`README.md` 顶部、`scripts/gen-og.mjs` 七张分享卡（`home` / `promo` = `EXERCISE · 健身知识库`，其余卡片按模块名）。

文案红线：不写「治疗 / 矫正 / 保证效果 / 最佳」这类词；全站口径是「健身知识学习与训练参考，非医疗建议」。

## 2. 100 字简介（可直接贴）

> EXERCISE 是一个给健身新手的「先查后练」工具：60 块肌肉的 3D 图谱、40 台器械怎么调、120 个动作要点、200 条带 USDA 出处的食物，还有免注册就能记的训练日志。不用先注册，也不卖课；先查清楚再练，练完记一笔，下周就能看见进步。

## 3. 三条渠道文案

### ① 小红书笔记（主渠道，见 docs/34 M16）

**标题**：健身新手别再瞎练了：先查后练

**正文**：

刚开始健身的时候，我最大的问题不是懒，是不知道从哪查起：这块肌肉到底练什么？这台器械怎么调？这个动作做几组？

所以做了一个小工具，叫 EXERCISE，核心就一句话：**先读懂身体，再动。**

它能做的事：

1️⃣ **查肌肉**：60 块肌肉，点开就能在 3D 图谱里转着看位置，起止点、神经支配写得明明白白，没校对的会直接标「待校对」。
2️⃣ **查器械 / 动作**：40 台器械的调节步骤与安全注意，120 个动作按「动作模式 × 运动平面」筛，想知道练哪块肌肉不用靠猜。
3️⃣ **记一笔**：不用注册，打开就能记训练；重量 × 次数 × 组数自动算总容量，进度页把同一动作的历史排在一起，涨没涨一眼看见。
4️⃣ **吃也有出处**：200 条食物数据来自 USDA，每条能追溯。

不卖课、不搞打卡返现，登录只是换设备同步的可选项，数据可以随时导出。

🔗 链接放评论区（或主页置顶）：www.exercise-journal.com

全站内容仅供健身知识学习与训练参考，非医疗建议。有写错的地方欢迎直接指出，会改。

**话题**：#健身新手 #健身知识 #力量训练 #健身app #先查后练

### ② 微信朋友圈 / 健身群（短）

> 做了个给健身新手的「先查后练」小工具：60 块肌肉 3D 图谱、40 台器械怎么调、120 个动作要点、200 条带出处的食物，还能免注册记训练、看进度。不用登录就能用，也不卖课。
> 👉 https://www.exercise-journal.com （宣传页：/promo）
> 内容仅供学习与训练参考，非医疗建议。

### ③ 即刻 / 知乎想法 / GitHub 简介（偏产品向）

> 做了个「先查后练」的健身知识库 EXERCISE：把肌肉、器械、动作、用餐和训练日志放进一个站点。查得到出处（USDA / 校对标注），记得下每次训练（免注册本机模式 + 可选云同步），数据可导出。不用注册，没有课程和广告。主打一个「先读懂身体，再动」。
> https://www.exercise-journal.com

## 4. 素材清单（`public/press/`）

| 文件 | 规格 | 用途 |
|---|---|---|
| `screenshots/01-home-1440.png` | 1440×900 | 首页首屏（价值主张 + 主 CTA） |
| `screenshots/02-promo-1440.png` | 1440×900 | `/promo` 宣传页首屏 |
| `screenshots/03-about-1440.png` | 1440×900 | `/about` 介绍页首屏 |
| `screenshots/04-progress-1440.png` | 1440×900 | 训练进度：3 次真实记录后的周报与纪录墙 |
| `screenshots/05-journal-1440.png` | 1440×900 | 记一笔：填好 3 组 60kg×8 的录入态 |
| `screenshots/06-muscles-1440.png` | 1440×900 | 胸大肌详情 + 3D 图谱高亮 |
| `screenshots/07-promo-390.png` | 390×844 视口 @2x（780×1688） | `/promo` 手机首屏 |
| `screenshots/08-home-390.png` | 390×844 视口 @2x（780×1688） | 首页手机首屏 |
| `promo-15s.webm` | 390×844，约 15 秒 | `/promo` 从首屏滚到收尾 CTA 的竖屏录屏（小红书视频笔记可直接传） |
| `qr-site.png` / `qr-promo.png` | 1000×1000 PNG | 通用入口二维码（首页 / `/promo`），`npm run shots:qr` 生成；海报、朋友圈、评论区图用 |
| `xhs/` | 15 张 1080×1440 + 头像 | 小红书成稿配图（详见 [docs/41 §0](41-xiaohongshu.md)） |

说明：04–06 与 `public/about/` 下的三张图是同一批（`scripts/shoot-about.mjs` 产出），`/about` 页直接引用它们；本脚本只做复制，不重复拍，避免两处不一致。

画面口径（2026-12-17 重拍确认）：02 / 07 的 `/promo` 是**固定深色舞台**（浅色系统主题下也保持深底浅字）；01 / 03–06 / 08 为站点浅色主题（脚本浏览器默认 light）。390 宽下页头隐藏版本徽标、保留「免责」完整可见（见 docs/38 P4）。**2026-12-17 全部重拍**：页头版本号已是 `v0.2`、about 截图记录日期为 12-17、分享卡 URL 为 `www.exercise-journal.com`（`gen-og` 7 张 + `shots:about` 3 张 + `shots:press` 8 张 + webm + `shots:xhs` 15 张 + 头像）。

## 5. 怎么重新生成

```bash
npm run build
# 另开终端
node node_modules/next/dist/bin/next start -p 3100
# 回到原终端
npm run shots:about   # 先拍 /about 的三张真实页面图（进进度页前会先记 3 笔真记录）
npm run shots:press   # 再产出 public/press/（截图 + 15s 竖屏录屏）
```

- 需要本机装了 Edge（与 e2e 同一 `PLAYWRIGHT_CHANNEL`，默认 `msedge`）；`BASE_URL` 可覆盖抓图目标。
- 跑之前确认 3100 没被别的服务占着（`Get-NetTCPConnection -LocalPort 3100 -State Listen`），否则 Playwright 会复用它。
- 文案改版口径：首页 / `/promo` 的标题、统计数字（440 / 60 / 40 / 120 / 200+20）变了，记得同步改本文案与分享卡（`node scripts/gen-og.mjs`）。
- 域名买好后：只改 `src/lib/site.ts` 的 `SITE_URL`（或 `NEXT_PUBLIC_SITE_URL`），重新出图、重跑 `gen-og.mjs` 与截图脚本；文案里的链接按新域名替换。
