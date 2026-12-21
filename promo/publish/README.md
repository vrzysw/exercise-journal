# 官方 API 自动发布 · 接入指南（2026-12-22 版）

> 背景：用户拍板「可以尝试接官方 API 发布内容」。本鱼做了前置自检 + 接入方案；当前环境**没有任何平台的官方 API 凭证**，所以还没发过一条。按本指南拿到凭证后，本鱼可以把 X thread 与 YouTube 视频接成「dry-run → 确认 → 发布 → 回读」。
>
> 自检结果见 `readiness.json`（`node scripts/check-official-api.mjs --write` 生成，只含「是否可达 / 是否已配置」，不含任何凭证值）。

## 0. 自检结论（2026-12-22 实测）

| 平台 | 官方发布 API | 现状 | 结论 |
|---|---|---|---|
| **X / Twitter** | X API v2：`POST /2/tweets` + 媒体上传 | 官方接口经代理可达；**无凭证** | ✅ 可接（最快，约 5–10 分钟准备） |
| **YouTube** | YouTube Data API v3：`videos.insert` + `thumbnails.set` | 官方接口经代理可达；**无凭证** | ✅ 可接（免费，约 10 分钟准备） |
| **TikTok** | Content Posting API（Direct Post） | 可探测；**无凭证** | ⚠️ 需应用审核才能公开发布，建议先手动 |
| **Instagram** | Instagram Graph API（`instagram_content_publish`） | 可探测；**无凭证** | ⚠️ 要专业号 + Facebook 主页 + Meta App 审核，门槛高，建议先手动 |
| 抖音 | 抖音开放平台（权限需申请审核） | 现有开放平台 CLI 只读、无发布权限 | ❌ 手动 |
| 微博 / 知乎 / B站 | 无面向个人开发者的通用发布 API | — | ❌ 手动 |
| Threads | Threads API 存在，但需 Meta App + 审核 | — | 暂缓（D5 可选） |

**为什么先接 X + YouTube**：两者官方发布 API 个人可自助开通、免费或极低成本、审核门槛低；其余平台要么要企业资质/应用审核，要么没有通用发布接口。**在拿到凭证之前，本鱼不写「自动发布」脚本、不代登录、不使用任何第三方自动化工具**（小红书被警告的教训）。

## 1. 网络前提（重要）

- 本机 **直连 `api.x.com` / `googleapis.com` 等是超时的**；系统 IE 代理开启 `http://127.0.0.1:7897`（Clash），走代理可达。
- 本鱼跑发布脚本时会带 `HTTPS_PROXY=http://127.0.0.1:7897`、`NODE_USE_ENV_PROXY=1`（Node 内置 fetch 走代理）。**发之前请确保 Clash 在运行**。
- 自检脚本已自动探测代理：`node scripts/check-official-api.mjs`（`--write` 更新 `readiness.json`）。

## 2. 需要你提供的凭证（填到仓库根目录 `.env.local`，不要发聊天里）

`.env.local` 已被 `.gitignore` 忽略（`.env*.local` 规则）。把下面几行加进 `D:\exercise\.env.local`（已有 Supabase 变量就保留，追加即可）：

```ini
# --- X / Twitter（OAuth 2.0 用户授权，Web App / Confidential client）---
X_CLIENT_ID=你的ClientID
X_CLIENT_SECRET=你的ClientSecret
X_REDIRECT_URI=http://127.0.0.1:8787/callback

# --- YouTube（Google Cloud OAuth，Desktop app 类型）---
GOOGLE_CLIENT_ID=你的ClientID
GOOGLE_CLIENT_SECRET=你的ClientSecret
GOOGLE_REDIRECT_URI=http://127.0.0.1:8787/callback
```

> 这些是「开发者应用」的 Client ID / Secret，**不是账号密码**；本鱼只做应用授权，登录与「同意授权」由你本人在浏览器点。授权换到的用户 token 也只存在本机 `.cache/publish-tokens/`（已忽略），不写日志、不写文档。

## 3. X / Twitter 接入步骤（约 5–10 分钟）

1. 打开 <https://developer.x.com> → 用你的 X 账号登录 → 进入 Developer Console / Dashboard。
2. 创建 **Project + App**（名字随意，如 `exercise-promo`）。
3. 进 App 的 **User authentication settings** → Set up：
   - **App permissions**：Read and write；
   - **Type of App**：Web App (Confidential client)；
   - **Callback URI**：`http://127.0.0.1:8787/callback`（必须与 `.env.local` 里 `X_REDIRECT_URI` 一致）；
   - **Website URL**：`https://www.exercise-journal.com`；
   - **Scopes**：勾 `tweet.read`、`tweet.write`、`users.read`、`media.write`、`offline.access`；
   - 保存。
4. 在 **Keys and tokens** 里复制 **OAuth 2.0 Client ID** 和 **Client Secret**。
5. **付费**：X API 现为 **pay-per-use 额度制**（`docs.x.com/x-api/getting-started/pricing`，2026-12-22 查阅）：
   - 在 Developer Console 购买 credits；官方文档写：新付费账号首次购买后可获 **$20 免费额度**，开启自动充值可再匹配最高 **$50**（共最高 $70，发放后 3 个月过期；以控制台显示为准）；
   - 写操作官方价目：`Post: Create` **$0.015/条**、`Post: Create (with URL)` **$0.200/条**、`Media Metadata` $0.005/次（媒体上传本身未单列）；
   - 所以一条 5 帖 thread（1 条带链接）+ 3 张图 ≈ **$0.26 左右**；若把链接放主页 bio 可省掉 $0.20，但归因会少一个来源。
6. 把 3 个值写进 `.env.local`，跑 `node scripts/check-official-api.mjs` 应看到 X 凭证「已配置 ✅」。
7. 告诉本鱼「X 凭证填好了」→ 本鱼先 **dry-run**：打印 5 条将发内容、媒体顺序、按官方价目估算的费用 → 你确认 → 本鱼起本地回调服务，把授权链接给你，你点开并点 **Authorize** → token 落盘 → 发布 → 回读帖子链接/ID 并记入台账。
8. 注意：X 对自动化/引流敏感——我们发的是**真实、单条、非群发**的内容；若账号被限制，立即停发并留档。

## 4. YouTube 接入步骤（约 10 分钟，免费）

1. 打开 <https://console.cloud.google.com> → 用你的 Google 账号 → 新建项目（如 `exercise-promo`）。
2. **APIs & Services → Library** → 搜 **YouTube Data API v3** → Enable。
3. **APIs & Services → OAuth consent screen**：
   - User type：**External**；填 App name、支持邮箱、开发者邮箱；保存；
   - **Scopes**：加 `https://www.googleapis.com/auth/youtube.upload`（上传）与 `https://www.googleapis.com/auth/youtube.readonly`（回读）；保存；
   - **Test users**：加你自己的 Google 账号；
   - （建议）之后把 Publishing status 改成 **In production**：未验证应用会显示「Google hasn't verified this app」警告页，点「高级 → 继续」即可；**Test users 模式下 refresh token 约 7 天过期**，如果不想每周重新授权就发到 production（以 Google 文档为准）。
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**：
   - Application type：**Desktop app**（桌面应用用 `http://127.0.0.1:8787/callback` 回环即可，无需登记跳转 URI；若用 Web application 则要登记同一个 URI）；
   - 复制 **Client ID** 和 **Client Secret**。
5. 把 3 个值写进 `.env.local`，跑自检确认「已配置 ✅」。
6. 告诉本鱼 → 本鱼先 **dry-run**（标题/描述/标签/缩略图/隐私设置）→ 你点授权、同意 scope → 上传：
   - **Shorts**：`promo/multiplatform/youtube/short.mp4`（9:16，53.7s）+ `short-cover.png`；
   - **Long**：`promo/multiplatform/youtube/long.mp4`（16:9，83.6s）+ `thumbnail.png`；
   - 隐私：`public`（显式设置；也可先 `unlisted` 给你过目再改 `public`）；`selfDeclaredMadeForKids=false`；
   - `#Shorts` 写进 Shorts 的标题/描述（平台按竖屏+时长判定）。
7. 配额（`developers.google.com/youtube/v3/determine_quota_cost`，2026-12-22 查阅）：
   - `videos.insert` 有**独立配额桶：默认每天 100 次**；`search.list` 同样 100 次/天；其余接口共享 **10,000 units/天**（缩略图 `thumbnails.set` 50 units/次）；
   - 上传**不再因「未验证应用」被强制私密**：YouTube Data API 修订记录 2026-11-02 写明该限制已取消（不传 `status.privacyStatus` 时默认 public，但账号自身设置可能影响，所以我们会显式传值）。

## 5. TikTok / Instagram（本次不接，原因与后续路径）

- **TikTok**：Content Posting API 的 Direct Post 需 App 通过审核后内容才公开；未审核应用只能发私密（仅自己可见）/草稿。要接需要：TikTok Developer 账号 → 创建 App → 申请 Content Posting API 权限 → OAuth 授权 → 先发测试稿确认可见性。**D1–D5 先手动发**（TikTok 网页/App 上传很快）。
- **Instagram**：需 Instagram 专业号（Business/Creator）→ 绑定 Facebook 主页 → Meta Developer App → `instagram_content_publish` 等权限（公开使用需 App Review）→ 用 Graph API 发轮播/Reel。**门槛高，D1–D5 先手动发**。
- 以后要接：先把账号升为专业号/绑定主页，再告诉本鱼，按上面路径补凭证。

## 6. 接上之后本鱼会遵守的边界

- **先 dry-run，再提交**：每条内容先打印/截图给你确认；你确认后才调用发布 API。
- **授权由你点**：OAuth 同意页必须你本人登录并点 Authorize；本鱼不代登录、不碰密码/2FA。
- **不改平台审核结果**：被限流/审核不过就停，不绕审核、不刷量。
- **每次发布后回读**：帖子 ID/链接、公开页是否可见、是否被限流；结果记入 `promo/multiplatform/` 台账与 `docs/48`。
- **凭证安全**：只读 `.env.local`；不打印、不写文档、不进 git、不发聊天；`.cache/publish-tokens/` 同样忽略。

## 7. 来源（2026-12-22 查阅）

- X API 定价：<https://docs.x.com/x-api/getting-started/pricing>（pay-per-usage；`Post: Create $0.015`、`Post: Create (with URL) $0.200`、`Media Metadata $0.005`）
- X 免费额度：<https://docs.x.com/x-api/getting-started/free-credits>（$20 首次购买后 + 最高 $50 自动充值匹配，3 个月过期）
- YouTube 配额：<https://developers.google.com/youtube/v3/determine_quota_cost>（videos.insert 独立桶 100/天；其余 10,000 units/天）
- YouTube 修订记录：<https://developers.google.com/youtube/v3/revision_history>（2026-11-02：未验证项目上传不再强制私密）

> 价格/配额/审核政策会变，发布前以各平台控制台/文档为准；本文件写的是 2026-12-22 的读数。
