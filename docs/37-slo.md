# SLO 与监控口径（M15-2 / M15-3）

最后更新：2026-12-17（v0.2.0 · 线上 `https://www.exercise-journal.com`）

> 先划边界：**Vercel Hobby、Supabase Free、GitHub Actions 免费档都没有商业 SLA**。下面的 SLO 是我们自己定、自己去量、用来决定「要不要停下新功能去修」的工程目标，不是对用户的赔偿承诺。
> 监控 = GitHub Actions 定时巡检 + 失败邮件通知，**不是 7×24 值班**；发现延迟最长 30 分钟。

## 1. 三条 SLO

| ID | 承诺 | 指标定义 | 怎么量 | 阈值 / 频率 |
|---|---|---|---|---|
| **SLO-1 可用性** | 公开内容随时能打开 | 12 个公开页（`/`、`/promo`、`/about`、`/muscles`、`/equipment`、`/exercises`、`/nutrition`、`/journal/new`、`/journal`、`/privacy`、`/terms`、`/disclaimer`）+ `/api/health` 全部 200、关键文案在、不是 404 兜底页；根域 `exercise-journal.com` → `www` 308 | `scripts/smoke-live.mjs`（纯 Node fetch，无依赖、无 secret）→ `.github/workflows/smoke-live.yml` 每 30 分钟 + 每次手动触发 | 月度巡检点成功率 ≥ **99.0%**（30 天 1440 点，允许 ≤14 次失败，约 7 小时） |
| **SLO-2 首包** | 页面不越做越重 | 首屏 JS：shared ≤ **115 kB**、单路由 ≤ **240 kB**（`npm run check:budget` 读 Next 构建产物）；速度参考：TTFB p75 ≤ **1.5 s**（中国大陆直连单点采样） | `check:budget` 在 CI 每次 push 必跑；TTFB 用 `curl -w` 采样（基线见 §3，非受控测点） | 体积：每次发布 0 超预算；TTFB：月度 p75 ≤ 1.5 s |
| **SLO-3 写入不丢** | 记一笔能落下 | 本机模式：保存后详情页/列表立刻可见（e2e 冒烟，每次 push）；云端模式：写失败进 outbox 重试，自动重试耗尽进**失败箱**（界面可见、可重试/丢弃，不静默丢数据）；发布前跑真实云端 `test:e2e:cloud` | e2e `smoke.spec.ts`（CI）；`cloud.spec.ts`（发布前人工）；`npm run analytics:report` 看 `workout_logged` 周趋势 + 失败箱 | 每次发布 cloud e2e 全绿；`workout_logged` 周环比不异常归零 |

**数据与备份（不是 SLO，但同样算可靠性）**：备份 = `.github/workflows/backup.yml` 每日 03:00 UTC `pg_dump`（artifact 保留 30 天），实测见 [docs/20-runbook.md](20-runbook.md) §12。免费档**没有** Supabase 面板里的每日快照/PITR，别指望它。恢复演练见 [docs/44-ops-handover.md](44-ops-handover.md)。RPO ≤ 1 天（每日一备）；RTO 目标 ≤ 30 分钟。

**诚实缺口**：`analytics_events` 只记成功事件（`page_view` / `workout_logged` / `login`），**没有失败事件的分母**，所以「云端写成功率」暂时算不出百分比，只能用「发布前 cloud e2e + outbox 失败箱 + 成功事件趋势」三个替代口径。要算真成功率需加 `workout_failed` 事件（动迁移 `0006` 的 check 约束），列入 M15-6 后续。

## 2. 怎么量（命令与节奏）

```bash
# 每次 push（CI 自动；本地可复跑）
npm run verify          # 单测 + 类型 + lint
npm run check:budget    # 首屏体积预算（需先 npm run build）
npx vitest run tests/unit/health.test.ts

# 每 30 分钟（GitHub Actions：smoke-live.yml）失败会发邮件到仓库 owner
node scripts/smoke-live.mjs                          # 探测线上；退出码 0/1
node scripts/smoke-live.mjs --expect-build ec1fdd9   # 另核线上构建号 = 刚推 commit
node scripts/smoke-live.mjs --base http://127.0.0.1:3100   # 探测本地
node scripts/smoke-live.mjs --json                   # 机器可读

# 发布后（人工）
# 1) 部署完成后跑上面 --expect-build；2) 涉及云端/数据时跑 npm run test:e2e:cloud

# 每周（人工，周一）
npm run analytics:report -- --since <周一日期>        # 访客/试记/登录/二记/归因，口径见 docs/42
```

**巡检覆盖不到的东西**（别把绿当成一切正常）：登录与云端写入（发布前 cloud e2e 覆盖）、3D 模型能否加载（e2e `muscle-atlas-3d`）、日志页交互（e2e）、数据库能否连上（`/api/health` 刻意不碰 DB，所以库挂了它仍绿）、`/api/track`（不阻塞业务，挂了页面照常）。

**构建号怎么来的**：`/api/health` 的 `build` 取 Vercel 注入的 `VERCEL_GIT_COMMIT_SHA` 前 7 位，本地 dev 取 git HEAD。部署窗口内（推送后几十秒）`--expect-build` 不一致只提示、不判失败；以部署完成后的人工核对为准。

## 3. 当前基线读数（2026-12-17，v0.2.0；域名切换提交 `ec1fdd9`，M15-2 上线提交见 docs/34 台账）

- **体积**（`npm run build && npm run check:budget`）：shared **103 kB / 115 kB**；最大路由 **224.7 kB**（`/journal` 系列）/ 240 kB；全部通过。
- **本地冒烟**：`smoke-live --base http://127.0.0.1:3100` 13/13 通过（页面 4–70 ms；构建号 `ec1fdd9`）。
- **线上冒烟**：`--expect-build <sha7>` **13/13 通过**（12 个公开页 + `/api/health` + 根域→www 308；单页 319–1041 ms，Node fetch 复用连接）；`/api/health` 已在线（`{"ok":true,"version":"0.2.0","build":"<sha7>"}`）；`smoke-live.yml` 手动触发 run #1 success。
- **冷连接 TTFB**（`curl -w`，中国大陆直连，2026-12-17 11:15 左右，**单次采样**，非 p75）：`/` 1.12 s、`/promo` 1.07 s、`/about` 0.98 s、`/muscles` 1.17 s、`/equipment` 0.53 s、`/exercises` 0.55 s、`/nutrition` 0.49 s、`/journal` 0.82 s、`/journal/new` 0.49 s、`/privacy` 0.92 s、`/terms` 0.65 s；总耗时 0.57–2.02 s。同一时段 Node fetch 远快于此（连接复用 + 无浏览器渲染），说明**大头在连接建立/跨境**，页面本身很轻。
- **写入**：e2e 全套 **136 passed / 6 skipped**（含「记一笔 → 保存 → 落到详情页」）；云端 e2e 3/3（2026-12-16）；outbox/失败箱有单测（线上暂无失败箱数据）。
- **备份**：`backup.yml` 最近 4 次均 success（#5–#8，最近 run `49970974075` / 2026-12-17 03:51 UTC，artifact `17077548994`，解出 `backup-2026-12-17T035129Z.dump` 375,979 B）；本地另留 `backup-2026-12-14T080209Z.dump`（365,521 B，`PGDMP` 头）。
- **恢复演练（M15-4，2026-12-17）**：本地 embedded-postgres 17.2 恢复成功一次——**0 ERROR**，9 张表 / 31 policies / RLS 9 表 / 触发器 4 / `analytics_summary` RPC 可查（1 行），pg_restore **1.3s**、全流程 **16.4s**；步骤与三个坑见 [docs/44 §3](44-ops-handover.md)。
- **发布**：`verify` 68 文件 / 737 测试 + lint + tsc；build 258 页；sitemap 252 条；e2e 136 passed / 6 skipped。

## 4. 错误预算与响应

- **预算**：SLO-1 月度 99.0% → 30 天 1440 个巡检点允许 14 次失败（≈7 小时）；SLO-2 每次发布 0 超预算；SLO-3 每次发布 cloud e2e 0 失败；失败箱出现任何一条即算一次事件。
- **分级**（值班人 = 仓库 owner，即本鱼的使用者本人；没有 7×24）：
  - 🟢 **Green**：单次巡检失败、下一次恢复 → 多半是网络抖动或部署窗口，记录不动作，看下一次是否绿。
  - 🟡 **Yellow**：连续 2 次失败（≥1 小时），或某页连续 2 次「缺文案/404 兜底」→ 当日排查：`node scripts/smoke-live.mjs --json` 看范围；看 Vercel Deployments / Supabase 状态页；必要时 Vercel Instant Rollback（步骤见 docs/44）。
  - 🔴 **Red**：连续 4 次失败（≥2 小时），或首页/根域跳转不可用 → 立即回滚 + 按 docs/44 逐项止血；当月预算用尽则**冻结功能发布**，只修稳定性，直到下月或连续 7 天全绿。
- **通知**：GitHub Actions 失败邮件（仓库 owner）；没有电话/短信告警。**巡检自己停了**（GitHub 对 60 天无提交的仓库会停用 scheduled workflow）由「每周 analytics 报告人工检查」兜底。

## 5. 已知限制（诚实清单）

1. 三方免费层均无 SLA；本文 SLO 是自定目标。
2. 发现延迟 ≤ 30 分钟；无值班；无外部拨测（只有 GitHub 海外 runner 与本机国内直连两个非受控点）。
3. `/api/health` 只证明「壳活着」；数据库/登录/写入不在巡检里（发布前 cloud e2e 覆盖）。
4. 写入成功率无全量分母（见 §1 缺口）。
5. 备份与恢复：备份在 GitHub Actions artifact（30 天保留）；恢复演练用本地 embedded-postgres 验证 dump 可恢复，**没有**在 Supabase 托管侧实操点恢复；`auth` 用户表不在 public 恢复路径里（免费档无 PITR），见 docs/44 §3.3。
6. 体积预算只在 CI 看首次加载；没有 RUM/LCP 数据。

## 6. 关联文档

- [docs/34-phase4-plan.md](34-phase4-plan.md)（阶段四台账）
- [docs/42-analytics.md](42-analytics.md)（匿名统计口径）、[docs/41-xiaohongshu.md](41-xiaohongshu.md)（运营台账）
- [docs/43-user-checklist.md](43-user-checklist.md)（域名/部署人工操作）
- [docs/44-ops-handover.md](44-ops-handover.md)（值班/回滚/恢复 runbook）
- [docs/20-runbook.md](20-runbook.md) §12（自动备份）、[docs/19-deploy.md](19-deploy.md)（部署与回滚）
