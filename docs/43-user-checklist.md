# 用户待办步骤清单（第四阶段 · 2026-12-17 更新）

> 域名 `exercise-journal.com` 已买好、实名通过、DNS 已配好；**后台与仓库侧的活本鱼已经全部接完**（Vercel、Supabase Auth、SITE_URL、素材重拍、二维码、文档）。小红书也已接入：用户扫码登录后，**xhs-01 器械篇已由本鱼于 2026-12-17 16:14 发布**（链接见 [docs/41 §4.1](41-xiaohongshu.md)）。现在**只剩 2 件需要你本人做的事**：确认/设置主页（可选）→ 告诉本鱼什么时候发 xhs-02 / xhs-03；另有一件「顺手帮测」的可选项。
> 相关文档：[docs/40 §6 执行记录](40-domain-candidates.md) · [docs/41 小红书](41-xiaohongshu.md) · [docs/34 台账](34-phase4-plan.md) · [docs/44 运维交接](44-ops-handover.md)

## 0. 一眼看全（只剩 3 件 + 1 件顺手帮测）

| # | 你要做的 | 大概耗时 | 依赖 | 状态 |
|---|---|---|---|---|
| 0 | 扫码登录小红书（已完成 2026-12-17，账号「青椒炒蛋」） | — | 无 | ✅ 已完成 |
| 0b | xhs-01 器械篇发布 + 评论区首条链接（已完成 16:14） | — | 第 0 步 | ✅ 本鱼已发 |
| 1 | 确认主页设置（昵称/简介/头像/背景图）——本鱼可代设，也可你自己设 | ~2 分钟 | 无 | ⬜ 待你拍板 |
| 2 | 告诉本鱼「发下一条」→ 本鱼用同一套已登录环境发 xhs-02 / xhs-03（你定节奏，建议隔 2–3 天） | 说一句即可 | 第 1 步 | ⬜ 待你 |
| 3 | 发完 24h/72h/7d 看笔记数据（本鱼也可用 MCP 拉），回填 docs/41 §4.1 | 2 分钟/条 | 第 2 步 | ⬜ 待你 |
| 4 | （顺手帮测）手机流量打开新域 → 登录一次 → 记一笔，告诉我结果 | ~3 分钟 | 无 | ⬜ 可选 |

> 下面「已完成」部分**不用你操作**：域名下单/实名/DNS 是你已经做完的；Vercel 验证、Supabase Auth、站点地址、分享卡、截图、15 张配图、头像、二维码、全部文档本鱼已做完。

---

## 已完成（不用你管，留作对照）

| 事项 | 结果 |
|---|---|
| 域名购买 + 实名 + DNS | ✅ 你已完成（`exercise-journal.com`；阿里云解析） |
| Vercel 域名验证 | ✅ `www.exercise-journal.com` = Production；根域 `exercise-journal.com` 308 → `www`；HTTPS 正常（`Invalid Configuration` 已消失）；旧 `exercise-journal.vercel.app` 保留 |
| Supabase Auth URL | ✅ 本鱼已改：`site_url` = `https://www.exercise-journal.com`；Redirect URLs 增 `https://www.exercise-journal.com/auth/callback`，保留旧域与 localhost（旧链接/旧登录回跳不坏） |
| 站点地址与 SEO | ✅ `src/lib/site.ts` 默认 `SITE_URL` = `https://www.exercise-journal.com`；sitemap 252 条、robots、canonical、og:url 全部跟随 |
| 素材重拍（含新域名） | ✅ 分享卡 7 张（`public/og/`）、真实页面图 3 张（`public/about/`，页头已 `v0.2`）、传播截图 8 张 + 录屏（`public/press/screenshots/`、`promo-15s.webm`）、小红书配图 15 张（`public/press/xhs/`，含新域 URL）、头像 `avatar-1000.png` |
| 二维码 | ✅ 三篇收尾页（`xhs-0N-5-end.png`）右下角带二维码（指向该篇落地页 + UTM）；通用入口 `public/press/qr-site.png`、`qr-promo.png` |
| 站点稳定性与运维 | ✅ 匿名埋点 `/api/track` + Supabase（M15-1）、发布/回滚/备份/CI 交接文档 [docs/44](44-ops-handover.md)、SLO 与健康检查 [docs/37](37-slo.md)、`/api/health` + 线上冒烟 `scripts/smoke-live.mjs`（M15-2） |

---

## 第 1 步：小红书账号主页（待确认，~2 分钟）

1. 登录已完成：用户扫码登录本机 xiaohongshu MCP 浏览器会话（账号「青椒炒蛋」，小红书号 4179627692）。
2. 设主页（与 [docs/41 §5](41-xiaohongshu.md) 一致，**直接复制**）——当前仍是原昵称「青椒炒蛋」，未改简介/头像/背景：
   - **昵称**：`EXERCISE 先查后练`（被占用就用 `EXERCISE·先查后练` 或 `先查后练 EXERCISE`）
   - **简介**：
     > 给健身新手的「先查后练」工具：查清每台器械、每个动作练哪，再把今天练了什么记下来。查得清、记得下、看得见。免注册。
   - **头像**：上传 `public/press/xhs/avatar-1000.png`（1000×1000，已生成好）
   - **背景图**：上传 `public/press/xhs/xhs-01-1-cover.png`（1080×1440，**已换成新域名版**；旧背景图停用）
3. 边界：不露个人身份、不冒充教练/医生/机构、不写虚构经历；对外只用「先查后练」工具号口吻（docs/41 §5）。

---

## 第 2 步：发 3 条笔记（xhs-01 ✅ 已发；xhs-02/03 待你定节奏）

1. **成稿与配图**：[docs/41 §2](41-xiaohongshu.md)（① 器械篇 `xhs-01` ② 肌肉篇 `xhs-02` ③ 训练日志篇 `xhs-03`）；配图在 `public/press/xhs/`（每篇 5 张，按文件名顺序传：`xhs-0N-1-cover.png` → `…-5-end.png`，1080×1440）；正文可直接复制。**xhs-01 于 2026-12-17 16:14 已发布**（笔记 id `6b2399cd000000002a004e7e`）并已发评论区首条链接。
2. **节奏**：不设固定日期。建议每条间隔 **≥2–3 天**，发一条先看一条的数据；建议 **19:00–22:00**；同一天最多 1 条。
3. **发布方式**：xhs-02 / xhs-03 由本鱼用同一套已登录环境（MCP + `xhs_publish.py`）发布，发布前只需用户说一句「发下一条」；发完本鱼立刻在评论区发对应 UTM 链接并回填台账。
4. **评论区链接**（发布后立刻发第一条评论并置顶，完整链接见 [docs/41 §4.2](41-xiaohongshu.md)）：
   - xhs-01：`https://www.exercise-journal.com/equipment?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-01`
   - xhs-02：`https://www.exercise-journal.com/muscles/pectoralis-major?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-02`
   - xhs-03：`https://www.exercise-journal.com/journal/new?utm_source=xiaohongshu&utm_medium=note&utm_campaign=xhs-03`
5. **关于二维码**：每篇第 5 张（收尾页）右下角有二维码（指向该篇落地页，带 `utm_medium=qr` 归因）。**小红书对图内二维码/站外导流较敏感**：如果笔记被限流或被提示导流，告诉本鱼，本鱼用 `XHS_NO_QR=1 npm run shots:xhs` 重拍无码版，只保留评论区链接和图内 URL 文字（两者已满足「每篇带链接」验收）。
6. **发完 24h**：可在评论区置顶补充一句（如「更新：有人问腿举机下放多深——到大腿跟踏板平行前一点，别让腰离开靠背」）；不编造评论、不刷量、不批量群发。
7. 7 天后本鱼复盘哪篇带来访问/试记，再决定下一批选题（docs/41 §1 的 04–10）。

---

## 第 3 步：回填台账（每条 2 分钟）

发完每条后，把「笔记链接 + 24h/72h/7d 的阅读/点赞/收藏/评论/关注」回填到 [docs/41 §4.1](41-xiaohongshu.md) 台账，或直接发给本鱼，本鱼帮你记账并按 `utm_source=xiaohongshu` 做归因（埋点已接好，访问/试记可查）。

---

## 可选 · 顺手帮测（M13-2 大陆真机复验，~3 分钟）

用**手机流量**（别用家里 Wi-Fi）打开 `https://www.exercise-journal.com` → 点「免注册记一笔」记一条 → 可选登录一次；告诉我：能不能打开、要不要等、登录有没有正常回跳。这就是 docs/40 §4 第 7 条的真机复验，结果记进 docs/40 §6。

---

## 本鱼接下来（不用你管）

- M15-2 SLO 与错误预算（`docs/37-slo.md`）、M15-3 发布/回滚、M15-4 备份恢复演练、M15-6 文档交接（`docs/44-ops-handover.md`）——**已完成**（2026-12-17 演练 0 ERROR，见 docs/34 台账）。
- 你发笔记后：按 UTM 归因回填台账、7 天复盘、决定下一批选题；如果你选择无码版，本鱼重拍 3 张收尾页。
- 每完成一条主线继续 7 段式汇报，并把「待用户」列在末尾。

## 只需要告诉本鱼这 3 句话（模板）

1. 「小红书账号是 xxx」（或发二维码/扫码）
2. 「xhs-0N 发了，链接 xxx」
3. 「24h 数据：阅读 x / 点赞 x / 收藏 x / 评论 x / 关注 x」（或直接丢截图）
