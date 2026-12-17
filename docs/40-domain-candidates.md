# 域名候选清单（M13-1）

> 写于 2026-12-15。给用户拍板用：看中哪个，本鱼按 [docs/33-mainland-access.md](33-mainland-access.md) 路线 A 去配。
> **当前阶段只出候选清单与比价，不付款、不迁 DNS。**
>
> 可用性探测：RDAP（`rdap.org` / Verisign / Google Registry），探测时间 2026-12-15 00:25–00:40（UTC+8）。
> 404 = 未注册（大概率可注册），200 = 已注册，000 = 网络超时无结论。
> **RDAP 只做初筛**：最终以注册商下单页为准（可能有溢价词、保留词、注册商加价）。
> 价格是 2026-12 的公开参考价，随汇率与活动浮动，**以下单页为准**。

## 1. 先说结论（推荐排序）

| 推荐 | 域名 | 参考价（首年/续费同量级） | 一句话 |
|---|---|---|---|
| **首选** | `exercise-journal.com` | ~$10.5–12/年（约 ¥80–90） | 和现在的 `exercise-journal.vercel.app` 完全同名，迁起来最稳，`.com` 信任度最高 |
| **备选 · 中文传播** | `xiancha.app` | ~$13.6–20/年（约 ¥95–145） | 「先查」拼音，7 个字母，小红书口播好念；`.app` 强制 HTTPS |
| **备选 · 短 .com** | `lianqiancha.com` | ~$11–12/年（约 ¥80–90） | 「练前查」拼音，含义直白；12 个字母稍长 |
| **备选 · 英文无连字符** | `exercisejournal.app` | ~$13.6–20/年 | 去掉连字符更好写；但 `exercisejournal.com` 已被别人注册，撞名风险最高 |
| **防守 / 备用** | `xianchahoulian.com`、`exercisekb.com`、`exercise-notes.com`、`readthenmove.com`、`exercise.wiki` | 各约 $11–20/年（`.wiki` 需查溢价） | 一次买 2–3 个就够，不必全买 |

**本鱼的推荐组合**：

- **最低方案（只看一个）**：`exercise-journal.com` ≈ ¥80–90/年。理由：和现有地址同名、迁移零品牌成本、站点已把 `NEXT_PUBLIC_SITE_URL` 抽成一处，换域只改一个环境变量 + 分享卡重生成。
- **推荐方案（英文主域 + 中文短链）**：`exercise-journal.com` + `xiancha.app` ≈ **¥180–230/年**。`xiancha.app` 用来口播/扫码/当短链，两个域都指向同一个 Vercel 项目。
- **想省事**：直接走阿里云或腾讯云买（支付宝/微信付款，`.com` 首年常有 ¥35–85 活动、续费约 ¥85–92）；想首续同价省心就走 Cloudflare Registrar（约 $10.46/年）或 Porkbun（$11.81/年，首续同价），但通常需要外币卡/PayPal。**先确认付款方式再选注册商。**

## 2. 候选明细（10 个）

| # | 域名 | RDAP 状态（12-15） | 含义 / 品牌契合 | 参考价 | 风险与注意 |
|---|---|---|---|---|---|
| 1 | **`exercise-journal.com`** | 未注册 404 | 与当前 `exercise-journal.vercel.app` 完全同名；"运动日志" 直接描述产品（查 + 记）；迁移时所有站内链接、sitemap、分享卡自动跟随；旧 vercel.app 可保留并存，老链接不坏 | 首/续 ~$10.5–12（Cloudflare ~$10.46、Porkbun ~$11.81）；国内平台首年约 ¥35–85、续费约 ¥85–92 | 带连字符、共 16 个字符，对小白略长；纯英文对中文新手不够「一眼懂」，需配中文名「EXERCISE · 健身知识库」 |
| 2 | **`xiancha.app`** | 未注册 404（探测中偶发超时，最终按 404 记；下单前复核） | 「先查」= 先查后练、先查再练；7 字符，全清单最短；小红书口播「xiancha 点 app」；`.app` 强制 HTTPS，和站点全站 HTTPS 一致 | ~$13.6–20/年（Cloudflare ~$13.6、Porkbun ~$14 起；国内注册商以控制台为准） | 拼音 `xiancha` 与「鲜茶 / 闲茶」同音，需要配合「先查」两个字出现；`.app` 在国内认知度低于 `.com`；HSTS 预载，不能跑 HTTP |
| 3 | **`lianqiancha.com`** | 未注册 404 | 「练前查」= 练之前先查一下；3 字拼音 12 字符；和产品动线「先查后练」一致，比「先查后练」全拼短 | ~$11–12/年（约 ¥80–90） | 不是现有品牌词，要重新做认知；12 字符仍偏长；「练前查」与站内口号「先查后练」措辞略有出入 |
| 4 | **`exercisejournal.app`** | 未注册 404 | 去掉连字符的英文名，与现有 slug 一致；`.app` 自带 HTTPS 强制 | ~$13.6–20/年 | `exercisejournal.com` 已被注册（200）——同名 `.com` 是别人的，用户容易把 `.app` 打成 `.com`；**撞名风险全清单最高** |
| 5 | **`exercisekb.com`** | 未注册 404 | "exercise knowledge base"，对应「健身知识库」定位；10 字符，干净 | ~$11–12/年 | `kb` 对小白是行话；品牌从 journal 转向 kb，和 slogan「记得下每一次训练」弱相关 |
| 6 | **`readthenmove.com`** | 未注册 404 | 「先读懂身体，再动」的英文直译；有主张、有记忆点、适合当 slogan 域 | ~$11–12/年 | 不含中文关键词；中文用户口口相传容易拼错（read / then / move 三截） |
| 7 | **`xianchahoulian.com`** | 未注册 404 | 口号「先查后练」全拼，和站内 slogan 一一对应 | ~$11–12/年 | 15 字符偏长，口播/打字都费劲；**适合当防守/后备，不适合当主域** |
| 8 | **`exercise-notes.com`** | 未注册 404 | 「运动笔记」；现产品是「查 + 记」，notes 兼顾记录属性 | ~$11–12/年 | 16 字符偏长；和 journal 形成品牌词分裂（以后两套叫法） |
| 9 | **`exercise.wiki`** | 未注册 404 | 短、干净，像「运动百科」，与知识库气质搭 | 新顶级后缀，约 $15–30/年；**是否溢价、续费多少以注册商为准**，国内平台可能不售或价高 | `.wiki` 国内认知度低；通用词开头易被误认为「官方维基」；续费与溢价不确定；**只作备选** |
| 10 | **`exercise-journal.cn`** | **待查**（CNNIC 无公开 RDAP，探测 404 不可信） | 与主域同名 `.cn`，国内用户最熟 | ~¥33–42/年（阿里云/腾讯云；腾讯云约 ¥33 起、阿里云约 ¥35 起、续费约 ¥38–42） | **docs/33 明确建议不买 `.cn`**：需实名认证、后续若走境内托管还要备案、转移审核更麻烦。只当「用户只认 `.cn`」时的防守项 |

**已探测到被占用（200，不要考虑）**：`exercisejournal.com`、`exercise.app`、`exercise.tools`、`exerciseguide.com`、`exerciselog.com`、`exercisewiki.com`、`xiancha.com`、`firstlift.com`、`firstlift.app`、`tryexercise.com`、`bodyfirst.app`、`firstrep.com`、`repnote.com`、`liftnote.com`、`gymlog.com`、`gymnote.com`、`exercisetool.com`、`exercisekit.com`。

**无结论（000 超时，已复核）**：`exercise.guide`（后测得 200 已注册）、`gymnote.app`（200 已注册）、`firstrep.app`（200 已注册）；`lianqiancha.app` 未定（探测抖动，未列入候选）。`.io` 系（`exercise-journal.io` / `exercisejournal.io` / `readthenmove.io`）404 可注册，但 `.io` 续费约 $40–76/年、与产品无关，**不推荐**。

## 3. 比价与预算口径

- `.com`：注册与续费最透明的是 Cloudflare Registrar（约 $10.46/年，按批发价）与 Porkbun（$11.81/年，首续同价）；国内阿里云/腾讯云首年常有活动（¥35–85），续费约 ¥85–92。
- `.app`：Cloudflare 十年约 $136（≈$13.6/年）；Porkbun 约 $14 起；Squarespace 约 $30/年（贵，不推荐）；国内平台以控制台为准。
- `.cn`：腾讯云约 ¥33–38/年、阿里云约 ¥35–42/年；需实名；**不建议作为主域**。
- **预算估算**（含 1 个主域 + 1 个中文短链，按首年/续费同量级）：
  - 只买 `exercise-journal.com`：**≈ ¥85–90/年**（国内平台活动价可能更低）。
  - 推荐组合 `exercise-journal.com` + `xiancha.app`：**≈ ¥180–230/年**。
  - 再加防守域（`xianchahoulian.com` + `exercise-notes.com` + `exercisekb.com`）：**再 +≈ ¥260/年**（非必要）。
- 价格来源（2026-12 检索）：Porkbun `.com` 五年成本页（2026-12-08 更新）、costgoat `.app` 比价（2026-11）、domain.guru `.app` 价格页（2026-11-28）、阿里云/腾讯云域名教程与比价页（2026-11/12）。汇率按 1 USD ≈ 7.1–7.2 CNY 粗算。

## 4. 买下之后要改什么（路线 A，拍板才做）

1. 注册商下单（建议同时开自动续费 + 隐私保护；国内平台需实名）。
2. DNS：按 Vercel「Add Domain」页提示加记录（常见做法：`CNAME www → cname.vercel-dns.com`，根域按 Vercel 提示用 A 记录或 `ALIAS`/`ANAME`；阿里云/腾讯云 DNSPod 都支持）。
3. Vercel → 项目 → Settings → Domains → Add，按提示验证；证书 1–5 分钟自动签发。
4. Supabase → Auth → URL Configuration：Site URL 与 Redirect URLs 加上新域（否则登录回跳旧域）。
5. 仓库侧：`src/lib/site.ts:16-17` 的 `SITE_URL`（`NEXT_PUBLIC_SITE_URL` 环境变量或默认值）改成新主域 → `src/app/sitemap.ts`、`src/app/robots.ts` 自动跟随；重跑 `node scripts/gen-og.mjs` 更新 7 张分享卡里的域名。
6. 保留旧 `exercise-journal.vercel.app` 不删（Vercel 双域并存，老链接不坏）；`xiancha.app` 也绑到同一项目（或 301 到主域）。
7. 真机复验：三个省/三网打开首页 + 登录一次 + 记一笔（即 M13-2 的恢复触发）。

**代码锚点**：`src/lib/site.ts:16-17`（`SITE_URL`）、`src/app/sitemap.ts:53`、`src/app/robots.ts:17`、`scripts/gen-og.mjs`（分享卡上的地址）。

## 5. 拍板结果与用户操作清单（2026-12-15 上午）

**已拍板（用户）**：只买 **`exercise-journal.com`**（不买 `xiancha.app` 及其他备选）；由用户本人下单。

**用户要做的事（只此三件）**：

1. 在注册商下单 `exercise-journal.com`：有外币卡/PayPal → Cloudflare Registrar（约 $10.46/年，首续同价）或 Porkbun（约 $11.81/年）；想用支付宝/微信 → 阿里云或腾讯云（首年常有活动，续费约 ¥85–92）。**开自动续费 + WHOIS 隐私保护**；国内平台按提示实名。
2. 买好后把域名管理页的 **DNS 记录** 按 §4 第 2 步配好（或直接把「域名买好了」告诉本鱼，本鱼把要加的两条记录/截图说明发你照抄）：`CNAME www → cname.vercel-dns.com`，根域按 Vercel「Add Domain」提示加 A/ALIAS 记录。
3. 告诉本鱼「域名已就绪」→ 本鱼做仓库侧全部改动（`SITE_URL`、重跑 `gen-og` + `shots:about/press/xhs`、补二维码、改 docs 地址、跑测试与复验），并给出一份**逐步后台清单**（Vercel Add Domain、Supabase Auth URL）；这两处后台如果要登录，由你照单点几下（或把登录态/截图给本鱼核对）。旧 `vercel.app` 保留。

**本鱼在域名生效前不动任何 DNS/代码里的地址**；期间先做 M15-1 埋点与浅色 a11y（见 docs/34 台账）。域名生效后按 §4 一步来，完成再按 7 段式汇报。

**逐步操作清单**：见 [docs/43-user-checklist.md](43-user-checklist.md)（2026-12-16 整理：买域名 → DNS/Vercel → 小红书主页 → 发布与回填；以及「只需要告诉本鱼的 3 句话」）。

---

## 6. 执行记录：域名已接入（2026-12-17）

**结果**：`exercise-journal.com` 已购买并完成实名；DNS 已配置。线上验证（2026-12-17 上午，本机）：

- `http://exercise-journal.com` → **308** → `https://www.exercise-journal.com/`；`https://www.exercise-journal.com/` → **200**（Vercel，证书正常）。
- Vercel 侧：`www.exercise-journal.com` 为 **Production**，`exercise-journal.com` 为 308 跳 `www`；用户此前截图里的 `Invalid Configuration` 已消失（用户配好 DNS 后自动通过）。
- 旧 `https://exercise-journal.vercel.app` 保留（双域并存，老链接不坏）。

**本鱼已完成（`9c500f7` 之后 → 见本次提交）**：

1. `src/lib/site.ts`：`SITE_URL` 默认值 → `https://www.exercise-journal.com`（`NEXT_PUBLIC_SITE_URL` 仍可覆盖）；sitemap / robots / canonical / og:url / 分享卡自动跟随（build 后 sitemap 252 条 locs 全部为新域，0 处 vercel.app）。
2. Supabase Auth（Management API 修改）：`site_url` → `https://www.exercise-journal.com`；`uri_allow_list` 增 `https://www.exercise-journal.com/auth/callback`，**保留旧** `https://exercise-journal.vercel.app/auth/callback` 与 localhost 两条（旧域登录回跳不坏）。
3. 素材全部重拍（含新域名）：`gen-og` 7 张分享卡；`shots:about` 3 张真实页面图（页头 `v0.2`、记录日期 12-17）；`shots:press` 8 张 + webm；`shots:xhs` 15 张 + 头像；`gen-qr` 新增 `public/press/qr-site.png`、`qr-promo.png`；三篇收尾页补了带 UTM 的二维码（`XHS_NO_QR=1` 可重拍无码版）。
4. 测试守护：`tests/unit/seo.test.ts` 增「默认 SITE_URL 为新域」；`tests/unit/xhs.test.ts` 增二维码存在 / 文档含新域 / 脚本不残留 `vercel.app`；`tests/unit/analytics.test.ts` 示例域名换新域（`shouldTrack` 对新旧域都放行）。
5. 文档：docs/39 / 41 / 43 / 34 / 38 / README 地址与状态更新；新增 [docs/37-slo.md](37-slo.md) 与 [docs/44-ops-handover.md](44-ops-handover.md)。

**用户还要做的**（与域名无关，见 [docs/43](43-user-checklist.md)）：设小红书主页（头像/简介已备好，背景图用重拍后的 `xhs-01-1-cover.png`）→ 按 docs/41 §2 发 3 条（C 半自动，节奏放慢）→ 把笔记链接与 24h/72h/7d 数据回填 docs/41 §4.1；另外 **M13-2 大陆真机复验**（手机流量/不同网络打开新域、登录一次、记一笔）需要你随手帮测，结果告诉我即可。后台不需要你再点了：Supabase Auth 已由本鱼改好；Vercel 无需加环境变量（代码默认值已是新域；若你曾在 Vercel 手动设过 `NEXT_PUBLIC_SITE_URL` 旧值，请在 Settings → Environment Variables 删掉或改成 `https://www.exercise-journal.com` 后 Redeploy）。
