# 运维交接手册（M15-3 发布/回滚 · M15-4 备份恢复 · M15-6 文档交接）

最后更新：2026-12-17（v0.2.0 · 线上 `https://www.exercise-journal.com`）

> 面向「接手这个站的人」和「三个月后的自己」。先给结论：**一切都是免费的第三方托管，没有 7×24 值班，也没有商业 SLA**；出问题按下面顺序看：`/api/health` → `smoke-live.mjs --json` → Vercel Deployments → Supabase Dashboard → 回滚/恢复。
> 相关：[docs/37-slo.md](37-slo.md)（SLO 与分级响应）· [docs/20-runbook.md](20-runbook.md)（功能故障速查）· [docs/19-deploy.md](19-deploy.md)（首次部署）· [docs/43-user-checklist.md](43-user-checklist.md)（用户待办）

## 0. 资产清单（东西都在哪）

| 资产 | 位置 / 值 | 归属 / 说明 |
|---|---|---|
| 线上站点 | `https://www.exercise-journal.com`；根域 `exercise-journal.com` 308 → `www` | 阿里云解析（`www` CNAME → Vercel；根域 A → Vercel 308），证书 Vercel 自动续 |
| 旧域名 | `https://exercise-journal.vercel.app` | 保留，老链接/老登录回跳不坏 |
| 代码仓库 | `github.com/vrzysw/exercise-journal`（**public**） | `main` 推上去 = Vercel 自动生产部署；PR/分支 = Preview |
| Vercel 项目 | 项目名 `exercise-journal`（Hobby 免费档） | 环境变量：`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`、`NEXT_PUBLIC_SITE_URL`（可省，默认已是新域）、`NEXT_PUBLIC_ANALYTICS`（可省，=on 仅本机联调） |
| Supabase 项目 | ref `tjjlisbiqlfgiaxchsqn`（Free 档，ap-southeast-2 新加坡） | 9 张表；迁移 `supabase/migrations/0001`–`0006` 已全部应用；Auth：`site_url` = 新域，redirect allow list 含新域回调 + 旧域回调 + localhost |
| GitHub Actions | `ci.yml`、`smoke-live.yml`、`backup.yml`、`bench.yml` | 见 §1–§4；仓库 Settings → Secrets 里只有 `SUPABASE_DB_URL`（备份用） |
| 本机工具 | `scripts/smoke-live.mjs`、`scripts/analytics-report.mjs`、`.cache/restore-drill/`（本地，不入 git） | 恢复演练脚手架与便携版 PG 17.2 |
| 账号与密钥 | GitHub / Vercel / Supabase / 阿里云 都在使用者本人手里 | 本鱼不持长期凭据；`.cache/` 里的 PAT 等不得入库、不外传 |

**注意**：仓库是 public 的，**任何 secret 都不能写进代码、docs 或提交历史**；`SUPABASE_DB_URL` 只放在 GitHub Secrets 与本地 `.env.local`（已 gitignore）。

## 1. 发布（Deploy）

```powershell
# 1) 本地质量闸（68 文件 / 737 条 + eslint + tsc；约 80–110s）
npm run verify
# 2) 构建 + 首屏预算（shared ≤115 kB、单路由 ≤240 kB）
npm run build
npm run check:budget
# 3) 涉及登录/云端写入时：发布前跑真实云端 e2e（需 .env.local 里有测试账号）
npm run test:e2e:cloud
# 4) 提交并推 main → Vercel 自动部署
git add -A; git commit -m "..."; git push origin main
# 5) 等 Vercel 部署完成（约 1–2 分钟）后核对
node scripts/smoke-live.mjs --expect-build <刚推的 sha 前 7 位>
```

- **推送网络**：本机 git 配置了 `http.proxy = http://127.0.0.1:7897`；Clash Verge 服务没在跑时 `git push` 会报 `Could not connect to server`（2026-12-17 实测：启动 Clash 后秒过；`api.github.com` 可直连但 git push 不行）。
- **部署怎么确认**：Vercel → 项目 → Deployments，最新 Production 的 commit 应等于刚推的 SHA；`https://www.exercise-journal.com/api/health` 返回 `{"ok":true,"version":"0.2.0","build":"<sha7>"}`（`build` 取 Vercel 注入的 `VERCEL_GIT_COMMIT_SHA` 前 7 位；本地 dev 取 git HEAD）。
- **发布后人工核对**（`smoke-live` 只测公开壳）：`/api/health` 的 `build` 一致；登录一次 + 记一笔能落库（或跑 cloud e2e）；`/api/track` 有事件进 `analytics_events`。
- **发布窗口**：推送后几十秒内 `--expect-build` 不一致只打印提示、不判失败；以部署完成后的人工核对为准。

## 2. 回滚（Rollback）

**首选：Vercel Instant Rollback（秒级，不污染 git 历史）**

1. Vercel → 项目 `exercise-journal` → **Deployments**；
2. 找到上一个已知正常的 **Production** 部署 → 右侧 `⋯` → **Instant Rollback**（或 **Promote to Production**）；
3. 域名不变、所有用户立刻回到旧构建；之后 `node scripts/smoke-live.mjs --expect-build <good-sha7>` 复核，涉及云端再跑 `npm run test:e2e:cloud`。

**代码层回滚（需要修历史时）**：`git revert <bad-commit>` → push（新 commit，安全）；不建议 `reset --hard + force push`，除非明确知道没人基于当前 main 工作。

**数据库回滚**：迁移 `0001`–`0006` 是**只增不删**（新表、新列/新函数/新策略），旧代码对新 schema 向后兼容，**回滚代码不需要回滚数据库**。若未来写破坏性迁移（删列/改类型），必须同一 PR 附回滚 SQL，并在发布前演练。

**演练记录（2026-12-17 凌晨）**：真实走 Vercel 自动部署，把 main 临时回退到上一版内容（`d2d22fd` = 上一发布内容）→ 线上回到旧版 → `3c7c602` 恢复 → 线上回新；验证了「push 即部署 + 回到旧内容即回滚」链路。代价是 git 历史多了两个 `rehearsal:` commit；真出事优先用 Instant Rollback，不产生历史噪音。

> 注意：回滚只回**代码/静态资源**；数据库、Auth 配置、DNS 不随回滚。若问题是数据/配置写坏，走 §3 恢复或 Supabase 面板改回。

## 3. 备份与恢复（M15-4，已实战演练）

### 3.1 备份怎么来的

- `.github/workflows/backup.yml`：**每天 03:00 UTC（北京时间 11:00）** 自动 `pg_dump -Fc` 整库（Session pooler 连接串在 secret `SUPABASE_DB_URL`），上传为 artifact `supabase-backup-<runId>`，**保留 30 天**（GitHub 免费档上限）；可手动 Actions → backup → Run workflow。
- 最近实例：run **#8**（`49970974075`，2026-12-17 03:51 UTC，artifact `17077548994`，zip 80 KB → 解出 `backup-2026-12-17T035129Z.dump` 375,979 B）；#5–#8 均 success。本机 `.cache/` 另留 `backup-2026-12-14T080209Z.dump`（365,521 B）。
- 下载：Actions run 页底部 Artifacts；或 GitHub API `GET /repos/vrzysw/exercise-journal/actions/runs/<id>/artifacts`（需 token）。**超过 30 天的备份要自己下载留档。**

### 3.2 恢复演练（2026-12-17，本地 embedded-postgres，成功）

脚本：`.cache/restore-drill/drill.mjs <dump 路径>`（本地脚手架，不入库；内含 PG 17.2 便携版 `pgsql/bin/` 与 `pgdata/` 临时集群，127.0.0.1:54329）。

结果是 **0 ERROR、已核对**：

| 项 | 结果 |
|---|---|
| 涉及表 | 9 张（analytics_events、body_metrics、diet_entries、profiles、routine_items、routines、workout_history、workout_sets、workouts） |
| 行数 | analytics_events 26 · profiles 5 · workouts 3 · workout_sets 6 · workout_history 3 · body_metrics 0 · diet_entries 0 · routines 0 · routine_items 0 |
| 结构 | policies **31**、RLS 开启 **9** 表、用户触发器 **4**、函数 `analytics_summary(timestamptz)` / `clear_journal()` / `exercise_records(text,date)` / `exercise_summary(date)` / `save_routine(jsonb,jsonb)` / `save_workout(jsonb,jsonb)` |
| RPC 冒烟 | `select count(*) from public.analytics_summary(now() - interval '7 days')` → 1 行 |
| 耗时 | initdb 6.3s → 起库 ~1.5s → **pg_restore 1.3s**（pre-data 0.5 / data 0.2 / post-data 0.4）→ 全流程 **16.4s**（含停库） |

**踩到的坑（照做就不会再踩）**：

1. dump 是整库（`pg_dump -Fc`，含 `auth`、`storage`、`realtime` 等 schema），但**恢复 public 业务数据**只需 `-n public`；一次性 `pg_restore -n public` 会在加 FK 时报错——因为 public 行（profiles/workouts… 的 `owner_id`）以 FK 引用 `auth.users`，而 public-only 恢复时 `auth.users` 是空的。
2. 解法是**三段式**：`--section=pre-data` → `--section=data` → `insert into auth.users(id) select distinct owner_id from 业务表 on conflict do nothing`（占位行，只为让 FK 通过，不改业务数据）→ `--section=post-data`。`drill.mjs` 已封装。
3. 本地 `initdb` 对中文 locale 打一行 `could not find suitable text search configuration`——非致命，忽略。
4. `analytics_summary` 的参数是 `p_since timestamptz`（不是 integer）；调用用 `analytics_summary(now() - interval '7 days')`。
5. 本机**没有** `pg_restore`/`psql`；用 `.cache/restore-drill/pgsql/bin/` 的便携版（PG 17.2；dump 由 PG 18.7 的 pg_dump 产出，17.2 可正常读）。

**下次重跑**：下载最新 artifact → 解压出 `backup-*.dump` → `cd .cache/restore-drill; node drill.mjs fresh/<dump>`（`fresh/` 放新 dump）。

### 3.3 真出事了怎么用备份恢复生产

1. 先止损：能回滚先回滚（§2）；确认是数据库层问题再动库。
2. 新建一个 Supabase 项目（或在现项目确认要清空后重置），跑 `supabase/migrations/0001`–`0006` 建结构（或直接 pg_restore 恢复）。
3. 恢复数据：用最新 dump + `pg_restore --no-owner --no-privileges -n public` 三段式（同 §3.2；对远端库把连接串换成新项目的 Session pooler，需先按迁移建好 `auth.users` 占位或先建好 Auth 用户）。
4. 改 Vercel 环境变量：`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY` 指向新项目 → Redeploy。
5. 改 Supabase Auth 的 `site_url` / redirect allow list（与 docs/19 §5 同）。
6. 验收：`node scripts/smoke-live.mjs --expect-build <sha7>`；`npm run test:e2e:cloud`；登录/记一笔；`npm run analytics:report -- --since <当天>` 应看到恢复后的历史事件。
7. RPO ≤ 1 天（每日一备，最坏丢最近 24h）；RTO 实测本地恢复 16.4s + 下载/建库操作，**< 10 分钟**。

**诚实缺口（写在前面，别指望）**：

- 免费档**没有** Supabase 面板里的每日快照/PITR，别指望它；备份在 GitHub artifact，30 天后过期。
- **auth 用户表不在 public 恢复路径里**：public 备份只保业务数据；`auth.users` 是 Supabase Auth 管理的表——灾难重建后用户需要重新注册/邀请重设密码（或走 `pg_dump` 里的 auth schema 全量恢复到**自建库**）。要覆盖 auth 的自动恢复，需升级 Supabase 付费档（PITR）或另做 `auth` 导出，**未做，列入后续**。
- 没有在 Supabase 托管侧实操点恢复过；演练在本地临时集群完成。
- 无 7×24 值班；发现延迟 ≤ 30 分钟（GitHub Actions 失败邮件）。

## 4. 监控与响应（M15-2，口径见 [docs/37-slo.md](37-slo.md)）

- 每 30 分钟：`.github/workflows/smoke-live.yml` 跑 `node scripts/smoke-live.mjs`，探测 12 个公开页 + `/api/health` + 根域 308；失败会发邮件给仓库 owner。
- 手动体检：`node scripts/smoke-live.mjs --json`（范围一目了然）；`--base http://127.0.0.1:3100` 测本地；`--expect-build <sha7>` 核构建号。
- 分级（值班人 = 仓库 owner）：🟢 单次失败看下一次；🟡 连续 2 次（≥1h）或某页连续 2 次缺文案/404 → 当日排查；🔴 连续 4 次（≥2h）或首页/根域不可用 → 立刻回滚/止血，当月预算用尽则冻结功能发布。
- 常见故障速查：

| 现象 | 先看 | 处理 |
|---|---|---|
| 全站打不开 / 5xx | Vercel Deployments 最新部署状态；`/api/health` | 新部署坏了 → Instant Rollback；平台故障 → Vercel status |
| 单页 404 / 缺文案 | `smoke-live --json` 看哪页；本地 `npm run build` 是否通过 | 回滚或修后重发 |
| `/api/health` 404 | 该 commit 是否已部署（Vercel 还在旧构建） | 等部署完成；查构建日志 |
| CI 的 `e2e` job 红、但 `smoke-live` 全绿 | 失败用例是不是 `muscle-atlas*`（键盘 Tab 循环 / 3D 重试） | 已知 CI 抖动（2 核 runner 慢，docs/38 R7），**不是线上故障**；重跑 CI，或按 R7 建议把两条改成等待条件/`test.slow()` |
| 登录失败 / 回跳错 | Supabase Auth 的 `site_url` 与 redirect allow list；浏览器 Network 的 `/auth/callback` | 补上 `https://www.exercise-journal.com/auth/callback` |
| 登录了看不到记录 | RLS、session、owner 不匹配 → docs/20 §1 | 按 runbook 查 |
| 写不进 / 一直「待同步」 | outbox、失败箱 → docs/20 §4、§10 | 按 runbook 处理；跑 cloud e2e |
| 备份失败 | Actions → backup 日志 | 多为 `SUPABASE_DB_URL` 密码字符/连接串问题（docs/20 §12） |
| 巡检自己停了 | GitHub 对 60 天无提交的仓库会停用 scheduled workflow | 重新 Enable workflow；每周 analytics 报告人工兜底 |

## 5. 密钥与轮换

- **Supabase DB 密码**：在 Supabase → Project Settings → Database 改；改完同步更新 GitHub secret `SUPABASE_DB_URL`（并本地 `.env.local` 如用到），否则次日备份失败。
- **Supabase anon key**：如轮换，更新 Vercel 环境变量 `NEXT_PUBLIC_SUPABASE_ANON_KEY` → Redeploy。
- **Vercel**：无长期 token 入库；部署靠 GitHub 集成。
- **本机 PAT / .env.local / .cache**：只在本地，`.gitignore` 已挡；任何时候不要贴进聊天/文档/提交。

## 6. 交接清单（接手人 30 分钟过一遍）

- [ ] 打开 `https://www.exercise-journal.com` 与 `/api/health`，记下 version/build；
- [ ] `node scripts/smoke-live.mjs` 跑一遍，确认 13 项全过；
- [ ] Vercel 看 Deployments / 环境变量；GitHub 看 Actions（ci / smoke-live / backup）最近状态；
- [ ] Supabase 看 9 张表、Auth URL 配置、迁移列表；
- [ ] 读 docs/37（SLO）、docs/20（功能故障）、本文件；
- [ ] 把 docs/43 的「用户 3 件事」转交/确认；
- [ ] 知道 3 个关键地址：线上、仓库、Supabase 项目。
