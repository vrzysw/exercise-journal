# 运维手册（runbook）

> 这份文档给「出事了怎么办」用。原则只有三条：
> 1. **先止血，再查因**——先把用户能用的路保住（导出备份、切回本机模式），再慢慢查。
> 2. **动数据之前先导出**。`/journal/data` → 下载 `journal.json`，十秒钟的事。
> 3. **不猜**。每条故障都写了「先看哪里」，看完那一眼再决定动手。

## 0. 三条最快的自救路

| 现象 | 第一步 | 为什么 |
|---|---|---|
| 页面白的 / 打不开 | 页头有没有「登录（可选）」→ 点「退出」回本机模式 | 云端适配器出问题时，本机模式永远可用 |
| 数据好像丢了 | `/journal/data` → 导出 JSON；再看浏览器 Application → Local Storage 有没有 `exercise.journal.v2` | 数据先落到手里，再谈修 |
| 记了但没同步 | 页头有没有「待同步 n」 | 有排队就说明数据没丢，等联网即可 |

## 1. 登录了却看不到自己的记录（RLS / owner 不匹配）

**症状**：登录成功，页头有邮箱，但 `/journal` 是空的；或者新记一笔后刷新又没了。

**先看**（Supabase → SQL Editor）：

```sql
select auth.uid() as me;                     -- 期望：你的 uuid，不是 null
select count(*) from public.workouts;        -- 期望：行数 ≥ 1（你记的那几条）
select owner_id, count(*) from public.workouts group by 1;
```

**判断**：
- `auth.uid()` 是 `null` → 会话没带上，问题在登录/redirect 配置（docs/19 §5），不在数据。
- 行存在但 `owner_id` 不是你的 uuid → 数据是用另一个账号写的（比如 demo 账号），当前账号当然读不到。
- 行存在且 `owner_id` 是你，但页面空 → 前端走的是**本机适配器**：点页头「退出」再登录，或看 `data-account-mode`。

**修法**：
1. 用正确账号登录，把本机那份搬到云端：`/journal/data` → 「带到云端」。
2. 若两个账号都有数据，分别导出 JSON，再用「导入」合并（导入是**整体替换**，先导大的那份）。

## 2. 「浏览器本地存储满了」/「浏览器不让本站保存数据」

| 文案 | 真因 | 处置 |
|---|---|---|
| 存储满了 | `localStorage` 配额（通常 5 MB）满了，多为导入大文件 | 导出 JSON → 清掉几条旧日志（或「删除我的全部记录」）→ 重新导入 |
| 不让本站保存数据 | 无痕模式 / 站点数据被禁用 / 第三方 Cookie 被拦 | 换普通窗口；允许本站存储；Safari 要关「阻止所有 Cookie」 |

本机模式下**写不进去就不假装写进去了**：界面会报错并且不切屏，填的内容还在。

## 3. 导入失败 / 迁移失败

**导入（`/journal/data`）**
- 提示「这不是一个合法的 JSON 文件」→ 选错文件了（截图、网页、CSV）。只认本站导出的 `journal.json`。
- 提示「来自更新的版本（v3）」→ 文件是未来版本导出的，先升级站点再导入。
- 提示「导入中断：已清空云端，但有 N 条没写进去」→ **用同一份文件重试**（导入不假装原子，但重复导入不会产生重复行：id 是固定的）。

**迁移（「带到云端」）**
- 只搬真实记录，`demo-` 开头的示例数据不搬（设计如此）。
- 搬之前先导出一次 JSON：这是唯一能回退的凭据。
- 搬完本机那份**仍然留着**，可以当备份；确认云端没问题后再清本机。

## 4. 队列卡住（一直「待同步 n」不清零）

**先看**：`/journal/data` 的队列卡片有没有 `error` 文案；Supabase → Logs 有没有 4xx/5xx。

| 现象 | 真因 | 处置 |
|---|---|---|
| 一直「待同步 n」，重试也不动 | 网络恢复了但引擎没被唤醒 | 点「立即重试」；或刷新页面（`startSync` 会重启） |
| 报 401 / 42501 | 会话过期或 RLS 不认 | 退出重新登录；再点「立即重试」 |
| 报 400（字段不合法） | 本地数据里有服务端不接受的字段 | 先导出 JSON 留底，再在界面里把那条删掉重记 |

**清队列（最后手段）**：DevTools → Application → Local Storage → 删除 `exercise.outbox.v1`。
**代价**：队列里的写操作**永久丢失**（但已经写成功的记录不受影响）。清之前务必先导出 JSON。

## 5. 改了代码，用户看到的还是旧版

**真因**：Service Worker 缓存了旧壳。**这不是 bug**，是离线能力必然的副作用。

**处置**：
1. 改了外壳资源就把 `public/sw.js` 的 `VERSION` 升一位（`exercise-shell-v3` → `v4`）；不升版本号，装过的用户永远拿旧缓存。
2. 用户侧：`Ctrl+Shift+R` 硬刷新，或 DevTools → Application → Service Workers → *Unregister*。
3. 排查时先在无痕窗口打开——无痕没有旧 SW，能一秒区分「代码问题」还是「缓存问题」。

## 6. Supabase 项目休眠 / 暂停

**症状**：本地一切正常，云端请求全部超时或 5xx。

**先看**：Supabase 控制台项目状态；`curl https://<ref>.supabase.co/auth/v1/health`。

**处置**：控制台里 Restore / Unpause（免费版闲置会暂停）。恢复后刷新页面，队列里的操作会自动补写。
**预防**：免费版别当生产用；真要长期跑，升级或换自托管 PostgreSQL。

## 7. 邮件发不出去（魔法链接）

| 报错 | 含义 | 处置 |
|---|---|---|
| `500 Error sending confirmation email` | SMTP 那一步就失败了 | 看 Supabase Logs 里的 535/550：多半是 SMTP 用户名或授权码错（QQ 邮箱的 Username 必须是完整邮箱，不是显示名） |
| `400 email_address_invalid` | 地址本身非法 | 常见是 `qq,com`（逗号）或漏了 `@` |
| 请求 200 但没收到信 | **接口成功 ≠ 邮件发出** | 内置 SMTP 只能发给组织成员、每小时约 2 封；查垃圾箱；看 Logs |

已配好 QQ 邮箱 SMTP（`smtp.qq.com:465` + 授权码），上限约 30 封/小时。

## 8. 数据恢复的三条路（按可靠度排序）

1. **导出的 JSON**（最可靠）：`/journal/data` → 「选一个备份文件…」→ 两步确认。
2. **GitHub Actions 每日 pg_dump**（2026-12-13 起）：见 §12；artifact 保留 30 天，可下载后 `pg_restore`。
3. **浏览器 Local Storage 原文**：`exercise.journal.v2` 的值直接复制出来存成文件，就是一份合法 JSON。

> 三种都拿到手再动手，别在一个地方反复试。免费档**没有** PITR/每日快照，别指望 Supabase 面板里的 Backups（那是付费层的）。

## 9. 什么时候该升级成「找人帮忙」

以下情况别硬扛，直接把现象 + 报错原文 + 你做过什么写下来：

- RLS 策略被改过、`auth.uid()` 长期为 null
- 反复出现 5xx 且 Supabase 状态页显示故障
- 数据出现了「不该存在的行」（跨账号、重复 id）

`docs/17-backlog.md` 里已经排好的改进项（自动备份、CI、自定义域名）在动手前先看一眼，避免重复劳动。

## 10. 数据页出现「同步不了的 n 条」

这不再是「等一等就好」，云端已经明确拒收（M4-7 失败箱）。按顺序做三件事：

1. **看原因**：每条下面都写着云端原话。`23514` 是数据不合约束（如时长 0、次数 0），
   `42501` 是权限（多半是没登录或换了账号），`22P02` 是类型不对（id 不是合法 uuid）。
2. **能改就先改**：回到那条记录把不合规的字段改掉存一次——队列会重新排一条新的同步，
   旧的那条点「丢弃这条」清掉即可（本机记录不会因此消失）。
3. **改不动才丢弃**：确认「这一步同步我不需要了」再点；之后若又编辑这条记录，会重新排队。

页头角标显示「同步失败 n」而「待同步」是 0，说的就是这种情况：**没有东西在自动重试了**。

## 11. 容量与降级（M8-5）

### 清单点（免费层，按 Supabase 2026 年公开额度）

| 资源 | 免费层额度 | 这个项目大概用多少 |
|---|---|---|
| 数据库体积 | 500 MB | 1000 条训练 + 3000 组次 + 1000 饮食 ≈ 1–2 MB；离满还很远 |
| 月出站流量 | 5 GB | 一次「全量导出」约 1 MB；压测 8 场景 × 10 并发跑 10 秒 ≈ 十几 MB |
| 数据库连接 | 直连约 60 / 连接池约 200 | 浏览器只发 REST，不占长连接；压测 50 并发是 REST 请求不是连接 |
| 邮件 | 内置 SMTP 有小时级上限（个人邮箱约 30 封/小时，见 docs/17 #15） | 每次登录 1 封；有密码登录后接近 0 |
| Edge Function / Cron | 免费层有限（docs/17 #12 曾卡在这） | 未用；自动备份改走 §12 的 GitHub Actions，不占 Supabase 额度 |

### 降级策略（每条都指到现有开关）

1. **邮件发不出去** → 用密码登录（M7-2）；验证码/魔法链接只在首次或改密时用。真到配额满，Supabase 会返回 429，登录页会显示「试得有点勤」。
2. **429 限流** → 离线队列有指数退避（`outbox-runner.ts` 的 30 秒兜底 + `isTerminalFailure` 把 429 当可重试）；前台读没有自动重试，用户重进一次页面即可。
3. **写请求被拒（5xx / 网络断）** → 继续用离线队列：新增/删除/撤销先入队，联网自动重放；**离线不修改**是刻意边界。
4. **导入太大** → `IMPORT_BATCH_SIZE = 100`，1000 条记录约 14 次请求；失败会指出「哪一批、多少条」。
5. **出站流量吃紧** → 列表默认 50 条/页、动作历史与进度走聚合 RPC（迁移 0002/0003 执行后生效）；没有「全量导出」以外的批量下载。
6. **想临时停写** → 还没有全局「只读开关」。现在能做的：退出登录切回本机模式（数据仍在云端，只是不再写）；真需要只读模式时再加，别在故障时现场发明。

### 升级判据（到任一条就考虑付费/迁项目）

- 数据库 > 400 MB，或月出站 > 4 GB；
- 每天登录邮件 > 50 封且压不下去（说明密码登录没被用起来）；
- 压测 p95 在**同一区域**仍 > 1.5 s（先排除跨洲 RTT——本次实测单次往返 ~360 ms，先换项目区域比升级有用）；
- 需要自动备份/定时任务（docs/17 #12）。

> 读数出处：`docs/30-bench.md`（1000 条档、S1–S8、RTT 证据）。升级前先复跑同一组场景，别拿旧读数当决策依据。

## 12. 自动备份（GitHub Actions + pg_dump，2026-12-13）

**一次配置，之后每天 03:00 UTC 自动跑**（`.github/workflows/backup.yml`）；没配 secret 时只打一行 notice，不会红。

1. 取连接串：Supabase → **Project Settings → Database → Connection string** → 选 **Session pooler** 的 URI，
   形如 `postgresql://postgres.<ref>:<密码>@aws-<n>-<region>.pooler.supabase.com:5432/postgres`。
   - **`aws-0` / `aws-1` 不能瞎猜**：2026-12-14 实测本项目（region `ap-southeast-2`）只认
     `aws-1-ap-southeast-2.pooler.supabase.com`；写成 `aws-0-...` 会返回
     `(ENOTFOUND) tenant/user postgres.<ref> not found`。以 Dashboard 里复制的那条为准。
   - 密码就是建项目时设的**数据库密码**；忘了可在同页 **Reset database password**（改了要同步更新 secret）。
   - 纯字母数字的密码最省事：`@ # / ? % :` 出现在密码里都必须 percent-encoding。
   - **不要**用 anon/service_role key 拼——那是 API key，不是数据库密码。
   - 也可以走 Management API 重置（需要 PAT 带 `database_config_write` 或更宽权限）：
     `PATCH https://api.supabase.com/v1/projects/<ref>/database/password`，body `{"password":"..."}`。
2. GitHub 仓库 → **Settings → Secrets and variables → Actions → New repository secret**：
   - Name：`SUPABASE_DB_URL`
   - Secret：粘贴上一步整条 URI
3. 手动验一次：Actions → **backup** → Run workflow；跑完在该次运行底部下载 `supabase-backup-<run_id>`。
4. 还原（本地有 Postgres 时）：
   ```powershell
   pg_restore --clean --no-owner --no-privileges -d "<目标库连接串>" .\backup-<时间>.dump
   ```
   免费档不要在线上库直接 `--clean` 试；先还原到本地 Postgres 核对。

**边界**：artifact 保留 30 天（GitHub 免费档上限）；超过 30 天的历史要自己下载留档。备份包含 `auth` schema（邮箱等账号信息），仓库必须是私有的。

**2026-12-14 实跑记录（端到端验证）**：run `49240319130` 成功；artifact `supabase-backup-49240319130`（74,882 B zip）解出
`backup-2026-12-14T080209Z.dump`（365,521 B），文件头 5 字节为 `PGDMP`（pg_dump custom 格式）。
失败过的两次（run #1/#2）都是同一个原因：secret 里密码含未转义 `[`，`pg_dump` 把密码里的一段当成了 port。
