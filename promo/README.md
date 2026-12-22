# EXERCISE · 多平台推广素材包（promo/multiplatform）

> 面向 **抖音、X/Twitter、TikTok、YouTube、Instagram** + **B站、微博、知乎**（另附 Threads / Reddit / 视频号 简要建议）。
> 一轮内容主题：**新手第一次进健身房 · 先搞懂 3 台器械（Gym 101）** + 站点四大模块介绍。
> 策略、热点依据、合规与发布计划：见 [`docs/48-multiplatform-promotion.md`](../docs/48-multiplatform-promotion.md)。

## 目录结构

```
promo/multiplatform/
├── douyin/      copy.md   cover.png(3:4)        video.mp4 (9:16, 61.5s, 中文配音)
├── tiktok/      copy.md   cover.png(9:16)       video.mp4 (9:16, 41.6s, English VO)
├── instagram/   copy.md   carousel-1..5.png(4:5) reel.mp4 (9:16, 34.9s, English VO)
├── youtube/     copy.md   thumbnail.png(16:9)   short-cover.png(9:16)  short.mp4(9:16, 53.7s)  long.mp4(16:9, 83.6s)
├── x/           copy.md   card-1-atlas.png / card-2-machines.png / card-3-journal.png (16:9, 1600×900)
├── bilibili/    copy.md   cover.png(16:9)       video.mp4 (16:9, 71.5s, 中文配音)
├── weibo/       copy.md   card-1..4.png(1:1, 1080×1080)
└── zhihu/       copy.md   fig-1..3.png(16:9, 1600×900)
```

- 每个平台一个 `copy.md`：**可直接复制的标题/正文/标签/置顶评论 + 配图顺序 + 手动发布步骤 + 红线自检**。
- 视频文件：`douyin/video.mp4`、`tiktok/video.mp4`、`instagram/reel.mp4`、`youtube/short.mp4`、`youtube/long.mp4`、`bilibili/video.mp4`
- 生成脚本（可重跑改文案/改图）：
  - 图卡：`scripts/shoot-multiplatform.mjs`（Playwright → PNG）
  - 视频：`scripts/render-multiplatform-videos.mjs`（Playwright 逐帧 + edge-tts 配音 + ffmpeg；需 `scripts/tts-edge.py`）
  - 站点截图：`scripts/shoot-mp-shots.mjs`
  - 桌面发布包：`scripts/build-desktop-pack.mjs`（给 copy.md 补 UTM + 组装桌面 `EXERCISE多平台推广\` 文件夹）
- 官方 API 接入（可选，需用户自备开发者凭证）：[`promo/publish/README.md`](publish/README.md)（X / YouTube 接入步骤 + 自检脚本 `scripts/check-official-api.mjs`）

## 怎么用（平台侧只需要 3 步）

1. 打开对应平台的 `copy.md`，把「正文/标题/标签」整段复制。
2. 按该文件「配图/素材」表上传图片或视频（顺序已标）。
3. 按「发布步骤」发出；发完把链接与 24h 数据回填到桌面 `EXERCISE多平台推广\00_发布清单与数据回填.md`（或 `docs/48` §8 的记录表）。

> **最省事的方式**：直接打开桌面 `C:\Users\化合价\Desktop\EXERCISE多平台推广\00_先看这里.md`。桌面文件夹按日期/平台/图文·视频组织好，文案里的素材路径已改成相对路径，链接已带 UTM。修改 `promo/multiplatform` 后重新运行 `node scripts/build-desktop-pack.mjs` 即可刷新（幂等）。

## 归因链接（可选，但强烈建议）

站内支持 `utm_source / utm_medium / utm_campaign` 三个参数并会写入匿名事件。**允许外链的平台**（X、YouTube 描述、微博、知乎、B站简介、IG/TikTok bio）建议用带参数的链接，便于知道哪条内容带来访问：

| 平台 | 建议链接 |
|---|---|
| X | `https://www.exercise-journal.com/?utm_source=x&utm_medium=social&utm_campaign=mp-gym101` |
| YouTube | `https://www.exercise-journal.com/?utm_source=youtube&utm_medium=video&utm_campaign=mp-gym101` |
| Instagram / TikTok（bio） | `https://www.exercise-journal.com/?utm_source=instagram&utm_medium=bio&utm_campaign=mp-gym101`（bio 只能放一个链接，可按周换参数） |
| B站 | `https://www.exercise-journal.com/?utm_source=bilibili&utm_medium=video&utm_campaign=mp-gym101` |
| 微博 | `https://www.exercise-journal.com/?utm_source=weibo&utm_medium=social&utm_campaign=mp-gym101` |
| 知乎 | `https://www.exercise-journal.com/?utm_source=zhihu&utm_medium=answer&utm_campaign=mp-gym101` |

## 发布与合规要点（速查）

- **手动发布**：本轮不接任何第三方自动发布/自动浏览工具（小红书已有前车之鉴）；MCP 能力核查结论见 docs/48 §6。
- **官方 API**：X / YouTube 可按 `promo/publish/README.md` 接入（需用户申请凭证；默认 dry-run，正式发布需用户授权）；TikTok / Instagram 暂不接（需 App 审核，门槛高）。
- **抖音 / B站**：不在画面/文案/评论放网址、二维码、站外联系方式；引导走站内「评论区置顶 / 主页」。
- **X / YouTube / 微博 / 知乎**：可直接放主站链接；不堆链接、不贴二维码。
- **IG / TikTok**：主站链接放 bio；外链不进文案。
- **每条都带**：真实数字（60 肌肉 3D / 40 器械 / 120 动作 / 200 食物 / 20 餐食 / 免注册日志 / 可选登录同步 / 导出 JSON / 免费）、「不是医疗建议」、不写「最好/治愈/第一」、不编用户数据。
- **BGM**：视频自带配音；TikTok/IG/抖音 发布时在 App 内叠**站内热门 BGM**（保留原声）；不要用未授权外部音乐。

## 素材与脚本改动后如何重生成

```powershell
# 1) 重拍线上截图（可选；已存在 .cache/mp-shots）
node scripts/shoot-mp-shots.mjs
# 2) 重出 20 张图卡
node scripts/shoot-multiplatform.mjs
# 3) 重出 6 条视频（可指定平台：douyin tiktok instagram youtube-short youtube-long bilibili）
node scripts/render-multiplatform-videos.mjs
# 4) 刷新桌面发布包（补 UTM + 重新拷贝）
node scripts/build-desktop-pack.mjs
# 5) 官方 API 就绪自检（只读，不打印凭证）
node scripts/check-official-api.mjs
# 6) 发布前全量自检（只读；2026-12-22 实测：10 平台 / 46 文件 / 32 素材一致 / 视频时长 / X 长度全部通过）
node scripts/check-desktop-pack.mjs
```

> 发布前建议先跑 `node scripts/check-desktop-pack.mjs`：它会核对桌面发布包里的文案可复制块、平台链接红线、UTM、素材哈希、视频时长与 X thread 字数；改动任何 `copy.md` 或素材后都应重跑一次。
