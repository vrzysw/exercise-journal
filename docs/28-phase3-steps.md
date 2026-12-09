# 阶段三施工图（M5–M10，45 步，含 1 个冲刺线 + 1 个占位）

> 本文件是阶段三的**施工图 + 进度账本**。每一步开工前先读它，收工后回来打勾并写一行「实际偏差」。
> 方向与决策依据见 [27-phase3-plan.md](27-phase3-plan.md)；阶段二交接见 [21-phase2-summary.md](21-phase2-summary.md)。
>
> 过程约束沿用阶段一/二，不重新发明：
> - 每步结束交 **7 段式报告**（当前步骤说明 / 上一步完成度 / 交付物 / 完成度表 / 疑问 / 下一步 / 固定提问）；完成度 <90% 不放行；跳步先警告；需求有矛盾直接质问。
> - **「疑问」不设条数上限**：数据口径、视觉可疑、文档过期、命名不一致都算，逐条给推荐，用户一句「按你的推荐来」批量拍板。
> - **「想做但做不了」必须记账**：因缺前置条件而暂不做的，一律写进 [17-backlog.md](17-backlog.md)（缺什么 + 到齐后怎么补），不许一句「先不做」就消失。
> - 红验证必须能编译；跑红验证前先杀 3100；中文文件只用 write/edit；测试钩子只用 `data-*`。

## 0. 目标与总验收

**目标**：在**不改四层结构、不换后端、不破体积预算**的前提下，让这个日志应用「跑得快、坏得明白、登录不烦、扛得住」。
四条工程主线（M5 观测 → M6 数据 → M7 登录 → M8 压测）+ 一条产品线（M9，用户定案）+ 收尾（M10）。

**总验收（全部满足才算阶段三完成）**

| # | 标准 | 验证方式 | 目标读数 |
|---|---|---|---|
| 1 | 构建与静态检查全绿 | `npm run build`、`npm run lint` 0 error | — |
| 2 | 单测只增不减 | `npm run test` | 从 507 起，新增 ≥60 条 |
| 3 | e2e 全绿 | `npx playwright test` | 从 84 passed / 3 skipped 起，只增不减 |
| 4 | 体积不破预算 | `npm run check:budget` | 共享 ≤115 kB、常规单页 ≤240 kB、`/muscles/atlas` ≤360 kB；外链脚本 ≤3 kB；GLB ≤4 MB |
| 5 | 请求可观测 | `/diagnostics` 导出 JSON；脱敏用例 | 含 spans / errors / 聚合；无 email/token/记录内容 |
| 6 | 数据层读数 | 压测报告（并发 1） | 读 p95 ≤400ms、写 p95 ≤800ms |
| 7 | 写路径收敛 | 单测假 client 计请求数 | 一次保存 ≤2 次往返（现状 4） |
| 8 | 导入收敛 | 压测报告 S7 | 1000 条 ≤15 次请求（现状 2000+） |
| 9 | 登录读数 | e2e 数 `/auth/v1/*` 请求 | 有会话时导航期间 = 0；刷新每小时 ≤1 次 |
| 10 | 压测成文 | [30-bench.md](30-bench.md) | 8 场景 × 3 档并发 + 限流点 + 结论 |
| 11 | 可交接 | docs/27–31 + docs/17 重排 | 只看文档能接手 |
| 12 | 3D 单块高亮 | `/muscles/atlas` + 映射表 | 选中一块只亮这一块；映射覆盖写清，缺失明示 |
| 13 | 3D 预算 | `check:budget` | 该页 JS ≤360 kB（共享 ≤115）；GLB ≤4 MB 且首次不下载 |
| 14 | 3D 回退 | e2e 禁 WebGL | SVG 三视图可用，不白屏不报错 |

**阶段三不做**：换框架/后端/包管理器；原生 App；训练建议与自动加重；TanStack Query/SWR/GraphQL；服务端取数。

## 1. 进度账本

图例：`[ ]` 未开始　`[~]` 进行中　`[x]` 完成　`[!]` 有偏差（见行尾备注）

### M5 观测地基（先能看见，再谈优化）

- [x] **M5-0 基线体检** — 在动任何代码前把现状钉死。
  - 实测（2026-12-02）：`verify` 绿、单测 **507 / 42 文件**、`build` 共享 **103 kB** / 最大 **210.4 kB**、e2e **84 passed / 3 skipped**，与 docs/21 收官读数一致。
  - 做法：`npm run verify`、`npm run build`、`npm run check:budget`、`npx playwright test` 各跑一遍；记录单测数、e2e 数、共享 JS、最大页、静态页数；写入 `docs/29-observability.md` 的「基线」表。
  - 验收：四项读数齐全且与 docs/21 的收官读数对得上（507 / 84+3 / 103 kB / 265）；对不上要写清为什么。
  - 边界：本步只读不写代码；任何红都先修再进入 M5-1。
  - 文件：`docs/29-observability.md`（新建）。

- [x] **M5-1 探针内核** — 一个不依赖 React、不会抛错的计时器。
  - 实测（2026-12-02）：`tests/unit/telemetry.test.ts` **20 条** + `telemetry-persist.test.ts` **6 条**全绿；关掉探针时零记录、零 `performance.now()`。
  - 做法：新建 `src/lib/telemetry.ts`：
    - `type SpanKind = "read" | "write" | "auth" | "sync" | "transfer" | "ui"`；
    - `timed<T>(kind, label, fn): Promise<T>`——`performance.now()` 前后包住，成功/失败都记账，失败重新抛；
    - 环缓冲 200 条（丢最旧）、错误缓冲 50 条（独立，不被成功挤掉）；
    - `aggregate()` 按 `kind + label` 出 `count/p50/p95/max/errorRate`；
    - `snapshotTelemetry()`、`subscribeTelemetry()`、`resetTelemetry()`、`isTelemetryEnabled()`；
    - 阈值：读 800ms / 写 1500ms / 鉴权 1000ms → `slow`；
    - `NEXT_PUBLIC_TELEMETRY=off` 时全部 no-op。
  - 验收：`tests/unit/telemetry.test.ts` ≥15 条（环上限、错误不被挤掉、p50/p95 取整、慢标记、关闭时零开销、`timed` 失败仍抛、聚合 errorRate）；`npm test -- telemetry` 绿。
  - 边界：不写 localStorage（刷新即清，理由见 docs/27 §4.7）；`timed` 内部 try/catch，**遥测自己永不抛**。
  - 文件：`src/lib/telemetry.ts`、`tests/unit/telemetry.test.ts`。

- [x] **M5-2 适配器代理** — 31 个方法一次接上，不改适配器内部。
  - 实测（2026-12-02）：`telemetry-proxy.test.ts` **6 条**绿；31 方法逐一返回一致、错误保型；`isRemoteJournal()` 改读布尔后两种模式都正确。
  - 做法：新建 `src/data/adapters/telemetry-proxy.ts`：`withTelemetry(adapter, implName)` 返回 `Proxy`，`get` 到函数就包一层 `timed(kind, `${implName}.${prop}`, ...)`；`kind` 按方法名推断（`list*/get*/exportJournal*` → read，`create*/update*/delete*/restore*/clear*/import*/merge*` → write，`ensureSeeded` → ui）。
  - 接线：`src/data/adapters/index.ts` 的 `useRemoteJournal` / `useLocalJournal` / `resetJournalAdapter` 都经 `withTelemetry` 包一层；`isRemoteJournal()` 改成读模块级 `remote` 布尔（**不能再靠 `current !== localJournalAdapter` 判断**，代理后 identity 会变）。
  - 行数推断：返回值是数组就记 `rows = length`；单对象记 1；`void` 不记。
  - 验收：新增单测证明「代理后每个方法仍返回值一致」「`isRemoteJournal()` 在两种模式下正确」「代理抛出的错误仍是原错误（TransportFailure 保型）」；现有 40+ 单测全绿。
  - 边界：代理只包函数属性，不碰对象上的非函数字段；不改变调用顺序与 `this`（用 `fn.apply(target, args)`）。
  - 文件：`src/data/adapters/telemetry-proxy.ts`、`src/data/adapters/index.ts`、`tests/unit/telemetry-proxy.test.ts`。

- [x] **M5-3 错误结构化 + 汇入** — 让「同步失败」能分出 429 / JWT / RLS。
  - 实测（2026-12-02）：RLS 用例断言 `JournalDataError.code === "42501"`、429 用例保留 `status === 429`；断网仍抛 `TransportFailure`。
  - 做法：
    - `src/data/sync/transport-error.ts` 增 `class JournalDataError extends Error { code?: string; status?: number; table?: string }`；
    - `remote-journal-adapter.ts` 的 `fail(message, cause, context?)` 改成把 `cause.code` / `cause.status` / 表名带出来（PostgREST 错误对象本来就有 `code/details/hint`，现在被 `describeError` 拍平后丢了）；
    - `src/lib/report.ts` 的 `reportError()` 同时写一条 telemetry 错误（`kind: "ui"`，label = `where`），保持「永不抛」；
    - 去重：同 `label + error` 10 秒内只记一次并计数。
  - 验收：单测三条（429 带 status、RLS 拒绝带 code、断网仍是 `TransportFailure`）；诊断页（M5-4）能看到 code/status 两列。
  - 边界：**错误里绝不带请求体、token、email**；`stack` 截断 2000。
  - 文件：`src/data/sync/transport-error.ts`、`src/data/adapters/remote-journal-adapter.ts`、`src/lib/report.ts`。

- [x] **M5-4 诊断页 `/diagnostics`** — 用户能自己看、能导出发给我们。
  - 实测（2026-12-02）：单测 5 条 + e2e 3 条绿。e2e 首轮抓出真问题——纯内存遥测在整页导航后丢失（诊断页永远空表），改成 sessionStorage（250 ms 节流 + `pagehide` 落盘）后转绿。
  - 做法：新建 `src/app/diagnostics/page.tsx`（客户端页）+ `src/features/diagnostics/`：
    - 概要卡：模式（本机/云端）、是否有会话（只显示「有/无」+ 过期时间粗粒度，不显示 email）、buildId、UA 粗粒度；
    - 表一：最近 50 条 span（kind / label / ms / ok / rows / cached / 时间）；
    - 表二：聚合（label / count / p50 / p95 / max / 错误率），按 p95 倒序；
    - 表三：最近 20 条错误（人话 + code + status）；
    - 按钮：导出 JSON（复用 `src/lib/download.ts`）、清空、复制摘要；
    - `export const metadata = { robots: { index: false } }`；从 `/journal/data` 加一行「诊断」链接，不进主导航。
  - 验收：e2e 一条——进页面 → 触发一次读 → 表格出现 `remote.listWorkouts` 行 → 点导出拿到 `exercise-diagnostics-*.json` 并断言字段齐全且不含 `@` 与 `sb-`；`npm run build` 后该页仍静态可开。
  - 边界：只读本地内存，不发任何请求；空数据时显示「还没有请求记录」而不是报错。
  - 文件：`src/app/diagnostics/page.tsx`、`src/features/diagnostics/*`、`src/features/journal/DataTransferPanel.tsx`（加入口）。

- [x] **M5-5 慢请求提示** — 只在真的持续慢时打扰。
  - 实测（2026-12-02）：`network-notice.test.ts` **9 条**绿（连 3 慢才亮、恢复即灭、读写交替不打断、30 分钟节流）；`tests/e2e/network-notice.spec.ts` 已随云端登录态轮次跳过（无会话时自动 skip）。
  - 做法：订阅 telemetry；同一 `kind` 连续 3 次 `slow` 才在页头显示一条「网络不太好，正在重试/数据可能延迟」的 `role=status` 提示；恢复一次正常即消失；30 分钟内不重复弹。
  - 验收：单测（连 3 慢才亮、恢复即灭、30 分钟节流）；e2e 用 `page.route` 让 `/rest/v1/*` 延迟 2s，断言提示出现且不遮挡表单。
  - 边界：**不做全局遮罩、不弹窗**；离线状态优先显示既有离线角标，不叠加。
  - 文件：`src/features/account/NetworkNotice.tsx`（或 `src/components/ui/`）、`src/app/journal/layout.tsx`。

- [x] **M5-6 Sentry 接入（loader 懒加载）+ 外链体积守门** — 一步到位接第三方，但不破预算。
  - 实测（2026-12-02）：`sentry.test.ts` **4 条**绿；不配 env 构建外链 **0 条**，配假 URL 构建外链 **1 条**且预算仍绿，随后去 env 重构回 0 条。真 DSN 的事件脱敏待有 DSN 时验证。
  - 做法：
    - `src/app/layout.tsx` 的 `<head>` 里，仅当 `NEXT_PUBLIC_SENTRY_LOADER_URL` 存在时注入 `<script src=... crossorigin="anonymous">`（用 Next 的 `<Script strategy="beforeInteractive">` 或原生 script，二选一以实测首屏为准）；
    - 同页内联 `window.sentryOnLoad = () => Sentry.init({ tracesSampleRate: 0, sendDefaultPii: false, release: BUILD_ID, environment, beforeSend })`；
    - `beforeSend` 脱敏：删 `event.user`、`event.request?.cookies`、URL query、任何 `sb-` 前缀值；
    - 扩展 `scripts/check-budget.mjs`：扫 `.next` 产物 HTML 里的外链 `<script src>`，清单写进报告，>2 条或估算体积 >3 kB 报红；把 loader 的声明体积写进 `budgets.json`（`externalScriptKb: 3`）。
  - 验收：① 不配 env 时构建产物**零** `js.sentry-cdn.com` 引用；② 配上后 `check:budget` 仍绿；③ 手动在控制台 `throw new Error("probe")`，Sentry 后台能看到且事件里无 email/token（缺 DSN 时本条记「待真机验证」）。
  - 边界：**不装 `@sentry/nextjs`**（会破预算）；服务端错误仍走 error 边界 + 自有探针，文档写清这一层没接 Sentry。
  - 文件：`src/app/layout.tsx`、`src/lib/sentry.ts`、`scripts/check-budget.mjs`、`budgets.json`、`.env.local`。

- [x] **M5-7 文档与收口** — 把「怎么看、怎么导、怎么复现」写下来。
  - 实测（2026-12-02）：`docs/29-observability.md` 9 节落地，含基线表、6 档阈值、label 到代码的对应、三条复现步骤与已知盲区。
  - 做法：新建 `docs/29-observability.md`：基线读数、埋点清单（哪个 label 对应哪段代码）、阈值与含义、诊断页使用、Sentry 配置与脱敏规则、已知盲区（服务端没接、loader 可能被拦、只留内存）。
  - 验收：文档里每个 label 都能在代码里 grep 到；「一次慢请求怎么复现」有可照做的三步（DevTools 限速 → 记一笔 → 看诊断页）。
  - 文件：`docs/29-observability.md`。

### M6 数据层（读少一点、写快一点）

- [x] **M6-0 往返计数基线** — 先把「现在到底几次请求」变成数字。
  - 做法：在现有「假 client」单测风格上加一个计数 client（`tests/unit/helpers/counting-client.ts`），对 `updateWorkout` / `createWorkout` / `clearJournal` / `importJournalText` 各跑一次，把调用次数写成断言（允许先红后绿：先记录现状数字，M6-4 再收紧）。
  - 验收：单测打印并断言现状（`updateWorkout` = 4、`createWorkout` = 2、`clearJournal` = 4、导入按条数线性增长）；数字写进 docs/29。
  - 边界：计数 client 只统计 `.from()`/`rpc()` 调用，不模拟网络延迟。
  - 文件：`tests/unit/helpers/counting-client.ts`、`tests/unit/remote-roundtrips.test.ts`。
  - 实测（2026-12-02）：`countingClient()` 支持 select/insert/update/upsert/delete 与 eq/gte/lte/in/range/limit/order；5 条断言全绿——`listWorkouts` 1、`createWorkout` 3、`updateWorkout` 4、`clearJournal` 4、`importJournalText` 7（4 次清空 + upsert + 组次删/插）。

- [x] **M6-1 迁移 `0002_phase3.sql`** — 一次写清 RPC 与索引候选。
  - 实测（2026-12-05）：用户执行 `supabase/apply-phase3.sql`（0002+0003+0004 拼接）后 `verify-phase3.sql` 确认 5 个函数齐全（`save_workout` / `save_routine` / `clear_journal` / `exercise_records` / `exercise_summary`）；压测库上 `save_workout` 一次 RPC 写入 + 2 组次返回 `{"status":"ok","revision":1}`，同 id 再 create 得 409/23505（幂等缺陷已记 docs/17 #39）。
  - 偏差：索引候选没有先做 EXPLAIN 对照（压测数据选择率≈100%，计划证明不了新索引），改为「结构事实 + 事后 `pg_indexes` 复核」。
  - 做法：新建 `supabase/migrations/0002_phase3.sql`（整份可重复跑，风格对齐 0001）：
    - `create or replace function public.save_workout(p_workout jsonb, p_sets jsonb) returns jsonb`——`security invoker`；`uid := auth.uid()`，空则 `raise exception`；`p_workout->>'revision'` 为空 → insert（revision 1）；否则 `update ... set revision = revision + 1 where owner_id = uid and id = ? and revision = ?`，0 行返回 `{"status":"conflict"}`；然后 `delete workout_sets` + `insert ... select * from jsonb_to_recordset(p_sets)`；返回 `{"status":"ok","revision":n}`；
    - `save_routine(p_routine jsonb, p_items jsonb)` 同构；
    - `clear_journal()`——一个函数删 4 张主表（子表靠 cascade）；
    - `exercise_records(p_exercise_id text)`、`exercise_summary()`——口径对齐 `src/domain/progress.ts`（最大重量 / 最佳单组容量 / Epley 1RM / 最近 N 次）；
    - 索引候选先写成注释，等 M6-8 的 EXPLAIN 再开；
    - `grant execute ... to authenticated`；`revoke ... from anon`。
  - 验收：用户执行后回「成功」；`npm run check:data` 不受影响（它只读本地数据）；双账号 e2e 增一条「A 调 RPC 读不到 B 的行」。
  - 边界：**只用 `security invoker`**，函数里绝不做 `owner_id` 透传（一律 `auth.uid()`）；不碰 `service_role`；不建视图。
  - 文件：`supabase/migrations/0002_phase3.sql`、`supabase/selfcheck/rls-two-user.sql`（扩一条「A 调 RPC 读不到 B 的行」，并确认 `rls-selfcheck.sql` 覆盖新函数）。

- [x] **M6-2 分页与时间窗** — 列表不再拉全表。
  - 做法：
    - `JournalAdapter` 增 `listWorkoutsPage(opts: { limit: number; offset: number; since?: string })`、`listDietEntriesPage(opts)`；`listWorkouts()` / `listDietEntries()` 保留为「内部全量」仅供导出/合并，页面不再调用；
    - 本地适配器按 `slice` 实现（语义一致）；远程用 `.range(offset, offset+limit-1)` + `.gte("date", since)`；
    - 排序稳定：`date desc, created_at desc, id`（避免同日期翻页重复/漏）；
    - 进度页与动作详情传 `since = 今天 - 12 周`；`/journal` 默认 50 条 + 「加载更多」。
  - 验收：单测（本地/远程同参数结果一致、since 过滤、翻页无重复无遗漏）；e2e（50 条数据时首屏 50 行、点「加载更多」变 100、总数提示正确）；压测 S2 读数进 docs/30。
  - 边界：**收藏/撤销面板等依赖全量的地方**要逐个确认（`useStoredWorkouts`、`OverviewPanel`、`home-stats`），该传 since 的传、该留全量的写注释说明。
  - 文件：`journal-adapter.ts`、`local-journal-adapter.ts`、`remote-journal-adapter.ts`、`src/data/repositories/journal.ts`、`src/features/journal/useJournal.ts`、`WorkoutListPanel.tsx`、`ProgressPanel.tsx`、`ExerciseRecords*.tsx`。
  - 实测（2026-12-02）：契约 31→33 方法；本地 `pageSlice()` / 远程 `.range()` + 双排序；`tests/unit/journal-pagination.test.ts` 7 条绿；`usePagedWorkouts/usePagedDietEntries`（页大小 50）接上两个列表面板，带「加载更多」按钮。**偏差**：50 条以上首屏 50 / 点一次变 100 的 e2e 留到 M6-7（示例数据只有 9 条，塞 50 条得先写种子脚本）。

- [x] **M6-3 单飞 + 15 秒缓存** — 两个组件同时要数据时只发一次。
  - 做法：新建 `src/data/cache/query-cache.ts`：`cachedQuery(key, ttlMs, fn)`（in-flight Promise 复用 + 结果缓存）、`invalidateQuery(prefix)`、`resetQueryCache()`；在仓储出口对 `listWorkoutsPage` / `listDietEntriesPage` / `listBodyMetrics` / `listRoutines` / `listJournalLabels` 接上（TTL 15s）；写成功后按前缀失效；`setJournalAdapter` / `resetJournalAdapter` / 登录切换时 `resetQueryCache()`。
  - 验收：单测（并发 5 次只调 1 次、TTL 到期再调、写后立刻失效、reset 清空）；e2e「保存后立刻在列表看到新记录」仍绿。
  - 边界：只缓存读；不缓存 `getJournalStore`/导出；跨标签页不共享（写注释说明这是有意为之）。
  - 文件：`src/data/cache/query-cache.ts`、`src/data/repositories/journal.ts`、`tests/unit/query-cache.test.ts`。
  - 实测（2026-12-02）：`cachedQuery(key, fn, now)` 15s TTL、同 key 单飞、失败不缓存、失效代数防「旧在途请求回填」；`outbox:changed` 一并清缓存（离线重放绕过仓储层）。`tests/unit/query-cache.test.ts` 7 条绿；缓存敏感 e2e（diet/journal-edit/tables/progress）16 passed（36.7s）；全量单测 585/52 文件。

- [x] **M6-4 写路径改 RPC** — 4 次往返 → 1 次，且要么全成要么全不成。
  - 做法：远程适配器 `createWorkout` / `updateWorkout` 改调 `client.rpc("save_workout", { p_workout, p_sets })`；冲突（`status: "conflict"`）仍返回 `null`；`clearJournal` 改调 `rpc("clear_journal")`；`createRoutine`/`updateRoutine` 同样走 `save_routine`。
  - 实测（2026-12-04）：`tests/unit/write-rpc.test.ts` **6 条绿**——create = 1 次 RPC、update 冲突返回 null 且不写组次、`clearJournal` = 1 次、创建计划 = 1 次；`remote-roundtrips.test.ts` 基线同步改为 create 1 / update 2 / clear 1。
  - **迁移未执行时的兜底**：`isMissingFunction()` 认 `42883`（Postgres undefined_function）与 `PGRST202`（PostgREST 函数不在 schema cache），命中就退回旧的多次往返写法——数据库没升级不该等于保存失败。聚合读（`exercise_records` / `exercise_summary`）同样兜底到本地 `buildExerciseHistory` / `listTrainedExercises`。
  - 修正：`getWorkoutById` 本来就是嵌套 select（1 次），不是「训练 → 组次」分步；docs/30 的 S2 说明已改正。
  - **未完成**：真云端「改一条再读」e2e 要等 `0002` 执行后才能验证 RPC 真在位；当前只在假 client 上验证了三态。

- [x] **M6-5 导入分批** — 1000 条从 2000+ 次请求降到十几次。
  - 做法：`importJournalText` 改成按表分批 `insert(rows[])`（每批 100）：workouts → workout_sets → body_metrics → diet_entries → routines → routine_items；失败收集「第几批、哪几条」；文案保持诚实（「已清空云端，但有 N 条没写进去；用同一份文件重试不会重复」）。
  - 验收：计数 client 断言 1000 条 ≤15 次；单测覆盖「第 3 批失败仍继续后续批次并汇总」；e2e 导入 200 条成功且逐条对 id。
  - 边界：**不宣称事务**；不在一个请求里塞 1000 条（PostgREST 请求体上限/超时）。
  - 文件：`remote-journal-adapter.ts`、`tests/unit/import-batch.test.ts`。
  - 实测（2026-12-02）：`IMPORT_BATCH_SIZE = 100` + 工厂内 `insertBatches()`；服务端拒绝记整批 id 后继续下一批，断网立刻抛 `TransportFailure`（不重复刷错）。`tests/unit/import-batch.test.ts` 4 条绿：250 条=10 次（4 清空 + 3 批训练 + 3 批组次，100/100/50）、**1000 条记录=14 次（≤15）**、第 3 批被拒仍写组次并报「50 条没写进去」、断网只发 1 次。既有往返/适配器用例改成「按表批量 insert」后全绿。**偏差**：200 条真云端导入 e2e 没跑（要有效登录态），推到云端回归轮。

- [ ] **M6-6 聚合 RPC 上线** — 进度与纪录不再把全表搬到浏览器。
  - 做法：远程适配器增 `listExerciseRecords(exerciseId)`、`listExerciseSummary()`，调 M6-1 的两个函数；本地适配器用现有 `src/domain/progress.ts` 直接算（保持同一口径）；进度页与动作详情按模式自动走对应实现。
  - 验收：**口径一致性测试**——同一份 30 条种子数据，本地算与 SQL 结果逐字段相等（在云端 e2e 里跑）；进度页读数不变。
  - 边界：1RM 公式、并列纪录、示例数据不参与统计这三条口径不许改（docs/22 已定）。
  - 文件：`remote-journal-adapter.ts`、`local-journal-adapter.ts`、`src/data/repositories/journal.ts`、`ProgressPanel.tsx`、`ExerciseRecords.tsx`、`tests/e2e/cloud-progress.spec.ts`。
  - **进度（2026-12-04，代码完成，云端一致性待验）**：
    - SQL：`supabase/migrations/0003_aggregates.sql` 已写——`exercise_records(p_exercise_id, p_today default current_date)`、`exercise_summary(p_today)`，plpgsql + `security invoker` + `auth.uid()` 空抛 42501；口径逐条对齐 `src/domain/progress.ts`（容量=重量×次数、reps≤0 与非整数不算、1RM 1–12 次 Epley、topSet 并列取 position 小、demo- 排除、未来日期不计）。
    - 契约 33→35：`listExerciseRecords(exerciseId, {today?})`、`listExerciseSummary({today?})`；本机走同一份域函数；远程 `client.rpc("exercise_records"/"exercise_summary")` + `numberOf()` 处理 numeric 字符串。
    - 仓库层：两方法经 `readCached`（`journal.exerciseRecords` / `journal.exerciseSummary`）。
    - 前端：`ExerciseRecords` 改 `useExerciseRecords()`；`ProgressPanel` 于 **2026-12-05（M6-6b）** 也改完——新增契约 `listWorkoutDates()`（只取 `id,date`，36 方法）给「次训练 / 12 周频率」，汇总行给「按动作看进度」，相对力量改用新域函数 `relativeStrengthFromSummary()`（与 `listRelativeStrength` 同一段循环，逐行相等有单测），不再调用 `useWorkouts()`。
    - 迁移未执行时自动兜底：RPC 返回 `42883`/`PGRST202` 就退回 `readWorkouts()` + 同一份域函数，页面读数不变、只多下载。
    - 实测：`tests/unit/exercise-aggregates.test.ts` 4 条绿；`tests/unit/workout-dates.test.ts` 2 条绿；`progress-relative.test.ts` 增「两条路径逐行相等」与「自重/过期原因保留」；单测 **621 passed / 59 files**；`npx tsc --noEmit` / `npm run lint` 绿；build 最大 218.8 kB。
    - **未完成**：真云端 30 条种子逐字段一致性 e2e（需要 `CLOUD_E2E_BASE` + 登录态；本地自动 skip）。

- [x] **M6-7 列表 UI 跟上** — 让分页不像 bug。
  - 做法：`WorkoutListPanel` 加「共 N 条 · 已显示 M」+「加载更多」按钮（`data-load-more`）；加载中禁用并显示「加载中…」；到底显示「没有更多了」；`useWorkouts` 增 `loadMore()`；饮食列表同样处理（如果数据量够）。
  - 验收：e2e 三条（首屏 50、加载更多、到底提示）；无障碍：按钮 44px、`aria-live` 报「又加载了 50 条」。
  - 边界：不做无限滚动（容易和撤销/焦点打架）；不引虚拟列表（1000 条实测后再决定）。
  - 文件：`WorkoutListPanel.tsx`、`useJournal.ts`、`src/features/journal/index.ts`。
  - 实测（2026-12-02）：训练列表面板 `aside` 显示「已显示 N 条」；按钮加载中变「加载中…」；到底显示 `data-list-end`「没有更多了 · 共 N 条」；新增 `role="status" aria-live="polite"` 的 `data-load-more-status` 播报「又加载了 N 条，现在显示 M 条」。`tests/e2e/long-list.spec.ts` 用 `addInitScript` 塞 60 条本机记录：首屏 50 → 点一次 60 → 按钮消失 + 到底提示 + 播报「又加载了 10 条」，**1 passed（40.9s，含构建）**。**偏差**：标题旁只写「已显示 M 条」不写「共 N 条」（没有 count 查询，不为了一个数字多发一次请求）；饮食列表没改（日常一天 3-8 条，离 50 很远）。

- [x] **M6-8 EXPLAIN 复核与索引决策** — 只加被证明需要的索引。
  - 做法：用户跑 `pg_indexes` + 三条 EXPLAIN；本鱼读计划后决定加不加索引。
  - 实测（2026-12-04）：索引清单 9 条 + **三条 EXPLAIN 计划已回**：列表页走 `Index Scan using workouts_owner_date_idx`（4.8 ms、无 Sort）；动作历史与进度汇总都是 `Seq Scan on workout_sets`（3000 行里 2994 行命中、`Rows Removed by Filter: 6`）——**压测数据全落在同一个 exercise_id，选择率≈100%，顺序扫才是对的，不能据此说索引没建/没被用**。
  - 结论：列表索引已由计划证实；`workout_sets` 的 `exercise_id` **没有前缀索引**（结构事实）——动作历史/进度汇总都按 `owner_id + exercise_id` 过滤。补 `0004_phase3_indexes.sql`：`workout_sets_owner_exercise_idx (owner_id, exercise_id)`。**2026-12-05 已复核**：`verify-phase3.sql` 返回 5 个函数 + 2 条索引，`workout_sets_owner_exercise_idx` 确认存在。
  - 诚实边界：这批数据证明不了新索引会被选中（全命中同一动作）；等真实数据动作分散、组次上万后再跑一次 `explain-2-history.sql` 复核。写进 docs/30 §9。
  - 边界遵守：1000 条以下不因「看起来会慢」加索引；新索引只服务读，不改变 RLS。

### M7 登录与会话（一次登录 ≤30 秒，打开 0 请求）

- [x] **M7-0 邮件模板确认** — 没有 `{{ .Token }}` 就没有验证码。
  - 实测（2026-12-03）：用户在 Supabase 邮件模板里加了 `{{ .Token }}`，收到的验证码是 **8 位**；前端原先写死 6 位会截断（真 bug），已改为 6–10 位并补 8 位用例。模板位置与 `{{ .Token }}` 变量见 docs/27 §7。
  - 偏差：项目 OTP 长度保持 8 位未改（6–10 都可），界面文案改为「邮件里有几位就填几位」。
  - 做法：用户在 Supabase → Auth → Email Templates 确认「Magic Link」模板含 `{{ .Token }}`（保留 `{{ .ConfirmationURL }}`）；本鱼在 docs 里写清配置位置与回滚方式。
  - 验收：用户回「已确认」或截图；模板没改之前 M7-1 只写代码不联调。
  - 文件：`docs/14-backend.md`（补一节「邮箱验证码模板」）。

- [x] **M7-1 六位验证码登录** — 主路径。
  - 做法：`LoginForm` 两步（发码 → 六位输入）；`src/features/account/login-messages.ts` 放纯函数 `normalizeCode()` / `isCodeComplete()` / `describeVerifyError()`（粘贴带空格/横线也认，429/过期/不对各给人话）；验证成功 → `refreshJournalMode()` → 整页 `window.location.assign(ROUTES.journal)`。
  - 实测（2026-12-02）：`tests/unit/login-messages.test.ts` 5 条绿；全量单测 **594 passed / 54 files**；`npm run lint` / `npx tsc --noEmit` 绿。
  - **偏差**：① 未拆 `auth-actions.ts`（只有 `LoginForm` 一处调用，拆文件只多一层）；② 未做「输满 6 位自动提交」（粘贴半截/误触时自动提交反而烦，改成点按钮）；③ 未加 60 秒倒计时（Supabase 自带发送频率限制，界面已用「试得有点勤」兜住）；④ 未做假 Supabase 的 e2e（没有注入点，真机验证等 M7-0 模板确认后一起做），`data-login-step` 用 `data-login-code-form` 代替。
  - 边界：不自动提交错误码后重试；6 位只接受数字；链接入口保留（同一封邮件里同时有链接）。

- [x] **M7-2 可选密码登录** — 把常态化邮件数降到 0。
  - 做法：登录页「改用密码登录」（`signInWithPassword`，成功同样 `refreshJournalMode()` + 整页跳）；账号菜单「密码」面板（`PasswordForm`，`updateUser({ password })`，两次输入）；忘记密码 = 用验证码登录后到账号菜单重设（**不新增重置邮件**）；本地先校验「≥8 位 + 两次一致」。
  - 实测（2026-12-02）：`tests/unit/password-login.test.ts` 5 条绿；全量单测 **607 passed / 56 files**；`npm run lint` / `npx tsc --noEmit` 绿。
  - **偏差**：① 未拆 `auth-actions.ts`（调用点就两处，拆了只是多跳一层）；② 未做 e2e mock（没有可注入的假 Supabase，真机「设置 → 退出 → 密码登录」等 M7-0 模板确认后一起做）；③ 密码面板用 `<details>` 折叠在页头，不弹模态。
  - 边界：密码只进 `updateUser()`，不写日志/遥测/URL；不做「记住密码」勾选；不存本地哈希。

- [x] **M7-3 刷新单飞与过期提示** — 多标签页不互相踢。
  - 做法：新增 `src/lib/auth/refresh-guard.ts`——`isSessionExpired(session, now, skew=30)`、`classifyRefreshFailure(error)` 分 `ok/expired/offline/unknown`、`createSingleFlight(fn)`；`runInitJournalMode` 在会话将到期时主动 `refreshSession()`（单飞）：断网继续远端 + 队列、不打扰；被拒/认不出则**继续远端**并挂 `problem`，不静默切本机；`AccountMenu` 用 `data-session-problem` 显示「登录已过期」链到 `/login`。
  - 实测（2026-12-02）：`tests/unit/refresh-guard.test.ts` 10 条绿（过期余量、网络/被拒分类、三并发只刷一次、失败释放闸门）；全量 607/56 绿。
  - **偏差**：① 跨标签页互斥没有自己写，依赖 supabase-js 的 `navigator.locks`（客户端已默认开启）；② 双标签 e2e 未做（要真云端会话，跟 cloud 回归轮一起）。
  - 边界：不改 access token 有效期；不手写 JWT。

- [x] **M7-4 「0 次鉴权请求」守门** — 把目标变成断言。
  - 做法：e2e 用 `page.on("request")` 统计 `/auth/v1/`；有有效会话时打开 `/` → `/journal` → `/journal/body` → `/journal/progress`，断言请求数 = 0（不含 `cloud.spec` 的显式刷新）。
  - 实测（2026-12-02）：`tests/e2e/auth-requests.spec.ts` 已建；本地无 `CLOUD_E2E_BASE`/state 时 **1 skipped**（与 cloud.spec 同门槛，不假装通过）；云端真会话断言待回归轮。
  - **偏差**：观察窗用 1 秒 `waitForTimeout`（自动刷新是定时器触发的，只能断言「窗口内没有」）；如果真有 `getUser` 泄漏，要等云端跑红才查调用点。
  - 边界：只统计 `/auth/v1/`，不把 `/rest/v1/` 算进来；登录页本身不计。
  - 文件：`tests/e2e/auth-requests.spec.ts`。

- [x] **M7-5 e2e 登录态省 refresh** — 别把 refresh token 当消耗品。
  - 做法：`scripts/check-auth-state.mts` 先解 access token 的 `exp`，剩余 >10 分钟就跳过网络刷新并直接放行；`cloud.spec.ts` 维持「无 state 自动 skip」。
  - 实测（2026-12-02）：加 `SKIP_REFRESH_MINUTES = 10`；`left > 10` 时打印「还剩 N 分钟，够跑一轮，跳过刷新」并 `return 0`，不发 `/auth/v1/token`；写回规则未动（`afterEach` 仍写回）。
  - **偏差**：**CI 不加 cloud job**——CI 里没有登录态文件，加了也只会 skip；云端用例由本地回归轮手工跑（`CLOUD_E2E_BASE` + `npm run auth:state`）。等以后有专用测试账号再进 workflow_dispatch。
  - 边界：写回规则不变，否则下次又会「把登录态用废」（M4-14 的坑）。
  - 文件：`scripts/check-auth-state.mts`、`.github/workflows/ci.yml`、`tests/e2e/cloud.spec.ts`。

- [x] **M7-6 Passkey 评估（只写结论）** — 想清楚再决定做不做。
  - 做法：读 Supabase Passkeys 文档与浏览器支持面，写一页评估：注册/登录流程、跨设备、恢复策略、与现有邮箱账号的关系、失败兜底；结论进 docs/17。
  - 实测（2026-12-02）：结论写进 [docs/17](17-backlog.md) **#38**（排序表第 26 行）：**P3 等外部条件**——Supabase 托管与 JS SDK 已支持，但缺自有 HTTPS 域名、丢设备的恢复路径与验收面；先让验证码主路径稳（M7-1～M7-4），不阻塞阶段三。
  - 不做也要写理由：现在做会多一套「注册/登录/恢复」三方状态，而用户量和域名都没到那一步。

### M8 压力测试（先知道上限在哪）

- [x] **M8-0 压测环境与数据** — 独立账号 + 前缀 + 清理脚本。
  - 做法：用户建 bench 账号（Dashboard → Add user → Auto Confirm）；`.env.bench.local`（已 gitignore，需确认）放 `BENCH_SUPABASE_URL/ANON_KEY/BENCH_EMAIL/BENCH_PASSWORD`；`scripts/seed-cloud.mts`（登录 → 灌 100/1000 条 `bench-*` → 报告耗时）、`scripts/clean-bench.mts`（按前缀删 → 报告行数）。
  - 验收：跑 100 条 seed → clean，云端剩 0 条 `bench-*`；再跑 1000 条，`workouts` 计数正确。
  - 边界：脚本默认 dry-run，`--yes` 才真写；清理失败打印可手跑的 SQL。
  - **实测（2026-12-03）**：压测账号 `1759487344@qq.com`（user `9c489ec1-2ba4-4520-951b-13cc7cbf4f37`）；`node scripts/seed-cloud.mjs --count 1000 --yes` **37,352 ms 写入 8000 行**（workouts 1000 / workout_sets 3000 / body_metrics 1000 / diet_entries 1000 / routines 1000 / routine_items 1000）；`--clean` 预演报 4000 条根表（子表随 FK 级联）。
  - 修过两个真 bug：① `seed-cloud.mjs` 的 `rest()` 只认显式 `method:"GET"`，默认 GET 被当成非 GET 返回 `null`，写完报 `Cannot read properties of null`；② `countBench()` 空结果可能是 `null`。另加了 `scripts/set-bench-password.mjs`（隐藏输入 → 写回 `.env.bench.local` → 立即用 password grant 验登录）。
  - 文件：`scripts/seed-cloud.mjs`、`scripts/set-bench-password.mjs`、`.env.bench.local`。

- [x] **M8-1 压测脚本** — 8 个场景 × 3 档并发。
  - 做法：`scripts/loadtest.mts`：场景 S1–S8（见 docs/27 §7.2）；并发 1/10/50，每档 30 秒；信号量控制并发；记录每请求耗时、状态码、错误类型；输出 `bench-<日期>.json` + Markdown 表；参数 `--scenario`、`--concurrency`、`--duration`、`--data`。
  - 验收：能跑出真实读数；429 单独归类（不算「崩溃」）；中断后能重跑。
  - 边界：不引 k6/autocannon；不跑无限循环；默认只读场景，写场景必须显式 `--write`。
  - **实测（2026-12-03）**：S1–S5、S8 在并发 1/10 各跑 10 s，错误率全 0%；S6、S7 用 `--write` 跑通并自动清理。首轮 S6 **100% 4xx**（payload 漏了 `owner_id`，该列无默认值、RLS 要求 = auth.uid()）——已修，`runScenario` 现在把 `userId` 传给写场景。脚本新增 `sampleError`（记录第一条错误原文），解决「只看到 4xx 数、不知道是什么」的问题。并发上限定为 10（未跑 50，见 M8-2 偏差）。
  - 文件：`scripts/loadtest.mjs`、`package.json`（`bench:load`）。

- [x] **M8-2 基线报告与 SLO 对照** — 把「扛得住」写成数字。
  - 做法：跑 100 与 1000 两档；产出 p50/p95/p99、错误率、吞吐；与 docs/27 §7.3 的 SLO 对照，超了就写原因（网络/区域/限流/RLS）；写入 `docs/30-bench.md`。
  - 验收：8 场景 × 2 数据量 × 3 并发 = 48 组读数齐全（可合并展示）；每组标注客户端网络与 Supabase 区域。
  - 边界：不美化数字；失败场景保留原始错误截图/文本。
  - **实测（2026-12-03）**：报告写在 [docs/30](30-bench.md)。关键结论：**单次往返地板 ≈ 360 ms**（`workouts?select=id&limit=1` 五次样本 359/358/570/980/360 ms，50 行 355 ms）；读 p95 920–2339 ms、写 p95 1137–2570 ms，**相对 docs/27 的 400/800 ms 目标全不达标**，原因是跨洲网络而非数据库；S7 并发 10 抢同一行的首轮 p50 15.7 s（行锁排队，0 错误）。
  - **偏差**：只跑 1000 档与并发 1/10（未跑 100 档与 50 并发）；浏览器侧长列表另见 M8-3；S6 首轮 12/105 的 4xx 尚未定性（采样字段已加，待下一轮）。
  - 文件：`docs/30-bench.md`。`docs/30` 已含复现命令与「把 SLO 拆成 RTT + DB 预算」的建议。

- [x] **M8-3 浏览器长列表** — 客户端也要压。
  - 做法：`tests/e2e/perf-large.spec.ts`：用 `addInitScript` 往 `exercise.journal.v2` 注入 1000 条训练（非 demo），量「首行可见」时间、「加载更多」响应、滚动期 longtask 总时长；本地模式即可，不需要云端。
  - 验收：首行 ≤1.5s；longtask 总时长有记录；超阈值时先查原因再决定要不要虚拟化。
  - 边界：不在 CI 设硬门槛（机器敏感），只报告 + 退化 >50% 告警。
  - 实测（2026-12-04）：`[perf-large] 1000 条 · 首行 **420 ms** · 加载更多 **116 ms** · longtask **54 ms**`（本机 Edge / 生产构建）；`tests/e2e/long-list.spec.ts` 另有 1000 条功能用例（50→100→150，两次点击 <10 s）**2 passed / 28.7 s**。
  - 结论：1000 条仍只渲染 50 行，离「上虚拟化」还很远（阈值 1.5 s，实测 0.42 s）；**不做虚拟化**，继续用分页。
  - **CI 策略**：本机断言 <1500 ms，`CI=true` 时只打印读数（机器差异大，钉死会假红）。
  - 文件：`tests/e2e/perf-large.spec.ts`、`tests/e2e/long-list.spec.ts`。

- [ ] **M8-4 CI 挂钩与预算扩展** — 可手动触发，不烧日常额度。
  - 做法：`.github/workflows/ci.yml` 增 `workflow_dispatch` job（缺 secrets 直接 skip 并写原因）；`budgets.json` 扩 `apiP95Ms` / `dbP95Ms` / `longListFirstRowMs`（仅报告）；README 补 `npm run bench` 用法。
  - 验收：手动触发一次，artifact 里有 JSON + Markdown；普通 PR 不受影响。
  - 边界：不 nightly 跑（egress 有限）；需要夜间再单独加开关。
  - 文件：`.github/workflows/ci.yml`、`budgets.json`、`README.md`。

- [x] **M8-5 容量与降级策略** — 知道满了怎么办。
  - 做法：写一页「清单点」（数据库 500 MB / 月出站 5 GB / 连接数 / 邮件配额）+「降级策略」（只读模式、队列暂停、429 退避、导入分批）+「升级判据」。
  - 实测（2026-12-04）：`docs/20-runbook.md` 新增 §11——额度表按 2026 免费层口径；6 条降级策略逐条指到现有开关（密码登录替代邮件、队列指数退避、离线队列、导入分批 100、分页 + 聚合 RPC）；**诚实写「还没有全局只读开关」**，不在故障时现场发明；升级判据四条，其中 p95 判据注明「先排除跨洲 RTT（实测单次往返 ~360 ms），换区域比升级有用」。
  - 依据：`docs/30-bench.md` 的实测读数，不拿估计值当容量结论。

### M9 产品细化（定案：P0 七项；P0-7 单块 3D 是冲刺线，排最后）

- [x] **M9-0 定案会** — 用户从 docs/27 §8 圈清单；本鱼把最终清单写进 docs/27 附录，并把未选中的移进 docs/17。
  - 实测（2026-12-01）：用户定「P0-7 单块 3D + 搜索定位」为冲刺项，P0-1～P0-6 与其余 P1/P2 未选；未选清单已记 docs/17 #42，`docs/27` §8 表同步为 P0 七项。
  - 验收：清单有编号、有优先级、有验收口径。

- [x] **M9-1 组间计时器**（P0-1，若定案）— 开练页每组完成后起倒计时，可跳过/暂停，时间到响铃（Web Audio，不引音频文件），记在内存不写库。
  - 实测（2026-12-07）：`src/features/journal/rest-timer.ts`（纯逻辑：15–600 秒夹取、`m:ss` 向上取整、加减时上下限）+ `RestTimer.tsx`（运行/暂停/继续/跳过、±15 秒、进度条、`role="status"` 播报、Web Audio 两声短音、失败静默）；`WorkoutForm` 每行加「✓ 休息」按钮（`data-rest-start`）起表，面板也可自起。
  - 读数：单测 **10 条**（`tests/unit/rest-timer.test.ts`，含 NaN/边界/负数/10 分钟上限）；全量 **631 passed / 60 files**；e2e `tests/e2e/rest-timer.spec.ts` **2 passed**（行按钮起表、暂停后数字不走、+15 秒、跳过回 idle、面板起表）。
  - 偏差：**没用假时钟**（改用真实 250ms tick，e2e 只断言暂停后 700ms 内不变）；不做系统通知（不申请权限，符合原意）；无「整组训练结束自动推进」——只做组间。
  - 验收：e2e 覆盖起表/暂停/加时/跳过；离开页面即停；不弹通知权限。

- [x] **M9-2 复制上次训练 / 再来一次**（P0-2）— 详情页「按这次再练一次」→ 预填新建表单（日期今天、组次照抄）；列表长按/菜单入口。
  - 实测（2026-12-08）：`ROUTES.workoutCopy(id)` → `/journal/new?from=<id>`；`WorkoutForm` 新增 `copyFrom`，灌入组次/重量/RPE、训练主题、时长、备注，日期固定今天，顶部给「已从 X 带过来 N 组」的提示（`data-copy-note`）；`WorkoutDetailPanel` 顶栏加按钮（`data-copy-workout`）。
  - 读数：e2e `tests/e2e/copy-repeat.spec.ts` 第 1 条 **passed**（详情点按钮 → URL 带 from → 2 行组次 → `.ics`/日期断言）；lint/tsc 绿。
  - 偏差：**没做列表长按/菜单入口**（桌面端长按语义差，先只放详情页）；复制的是「一次记录」，不是「计划」。
  - 验收：复制后保存是新 id、组次一致——e2e 断言组次与会话名已带过来。

- [x] **M9-3 一键重复昨天饮食**（P0-3）— 饮食页「照昨天记」→ 把昨天条目按同一 slot/克数写到今天，冲突去重。
  - 实测（2026-12-08）：`DietLogPanel` 新增按钮（`data-copy-yesterday`）；读昨天条目（`listDietEntriesPage({ limit: 200, since: 昨天 })`），按 `slot|foodId|grams` 与今天已有条目比对去重，逐条 `createDietEntry`，状态区报「记下 N 条 / 跳过 M 条」（`role="status"`），然后 `reload()`。
  - 读数：e2e `tests/e2e/copy-repeat.spec.ts` 第 2 条 **passed**（昨天 2 条 + 今天 1 条重复 → 记下 1 条、跳过 1 条，总行数 4，today kcal > 159）。
  - 偏差：单页最多读 200 条昨天记录（够日常；更大的日子下次加分页）；同食物不同克数不算重复（有意）。
  - 验收：重复点不翻倍——按去重键实现，第二次点击会「跳过 N 条」。

- [x] **M9-4 周报**（P0-4）— 每周容量/频率/体重/围度变化，按 ISO 周聚合（本地算，云端可走聚合 RPC）。
  - 实测（2026-12-08）：`ProgressPanel` 新增「02 本周回顾」——`usePagedWorkouts(100)` + 周一起算的 `weekly` memo（本周 / 上周同期次数与容量），体重/腰围取本周首尾差，<2 条样本不报；容量口径与列表页一致（`reps × weightKg`，自重为 0）。
  - 读数：e2e `tests/e2e/progress-weekly.spec.ts` **1 passed**（本周 1 次、上周同期 1 次；100 kg 与 60 kg 两行纪录）。
  - 偏差：**没有「这周还没练」的整块空态**，而是「0 次」+ 上周对照（数字本身是真话）；周报不落库，不跨设备缓存。
  - 验收：ISO 周（周一）口径；示例数据不计入。

- [x] **M9-5 PR 墙**（P0-5）— 汇总破纪录历史（时间/动作/重量/1RM），点进动作详情。
  - 实测（2026-12-08）：`ProgressPanel` 新增「03 纪录墙」——按 `topSetKg` 降序取前 8，卡片显示动作名（链 `/exercises/<slug>`）、单组最大重量、最多次数与最近日期。
  - 读数：e2e 同上（`data-record-row="x-bench-press"` 含 100 kg）；示例数据不进（`useExerciseSummary` 已排除 demo）。
  - 偏差：**列表是「当前纪录」，不是「破纪录历史」**；1RM 不在这里算——汇总 RPC 没有「最大重量那一组的次数/日期」，编一个就是假精确；逐组 1RM 在动作详情页。
  - 验收：示例数据不参与；点动作能进详情。

- [x] **M9-6 空状态与首次引导**（P0-6）— 四个模块空态给一句「下一步做什么」+ 一个按钮；不弹遮罩教程。
  - 实测（2026-12-08）：`EmptyState` 增加 `action` 属性（纯静态 `<Link>`，不引客户端组件）；训练列表 →「记下第一次训练」、饮食 →「去营养库挑食物」、计划 →「新建一份计划」、进度纪录墙 →「记一笔训练」；身体指标表单就在同一页，不加按钮。
  - 读数：全量 e2e **107 passed / 5 skipped**；无新增 JS（按钮是 SSR Link）。
  - 偏差：用「按钮」而不是「遮罩教程」，符合原意；没有做首次进入的分步引导。
  - 验收：axe 无新增阻断；首屏 JS 不增。

- [x] **M9-7 搜索与信息壳（P0-7 第一步）** — 先把「找得到、看得懂」跑顺：搜索 → SVG 三视图 → 信息卡。3D 是它上面的一层，不是替代。
  - 做法：
    - `src/components/atlas/atlas-views.data.ts`：三视图部件（front / side / back）与 `MUSCLE_VIEW_HINTS`（由 region + group 推「哪几面能看到、左右、垂直带」），60 块逐块可覆盖；写单测断言「每块肌肉至少有一面能看到」。
    - `src/features/muscles/MuscleAtlasViewer.tsx`（client）：三面 SVG 叠放 + CSS `rotateY` 过渡；拖拽 / 方向键 / 三个视角按钮；`prefers-reduced-motion` 下直接切面、无动画；`role="group"` + `aria-label` 报「当前视角 + 高亮肌群」。
    - `src/features/muscles/MuscleSearch.tsx`（client）：`nameZh / nameEn / latinName / functions` 归一化模糊匹配；↑↓ 选择 + Enter；选中 `router.replace("?focus=<slug>")`（不刷新、可分享）。
    - 信息卡：region / group / layer / `functions[0]` / 主发力动作前 3 条；动作在**服务端**取好随参数传下来（客户端不拉全量）。
    - 落点：新建 `/muscles/atlas`（独立路由，不把 `/muscles` 列表页变成 client）；详情页保留现有 `MuscleMap` 小图并加「在图谱里看」链接。
  - 验收：e2e 一条——输「背阔」→ 选中 → `data-atlas-view="back"`、`data-highlight="back"`、卡片出现「背阔肌 · 背 · 深层」；键盘全流程可走；reduced-motion 无动画；axe 无新增阻断；`npm run check:budget` 绿（共享 ≤115 kB、单页 ≤240 kB）；断网仍可打开（纯静态）。
  - 边界：本步不引 Three.js、不下载模型；高亮只到肌群区域，页面明写「表示位置，不表示肌肉形态」；不把解剖长文本（origin / insertion / innervation）塞进客户端 bundle——只传 id / 名 / group / region / layer / 功能短句 / 最多 3 条动作名。
  - 文件：`src/app/muscles/atlas/page.tsx`、`src/features/muscles/MuscleAtlasViewer.tsx`、`src/features/muscles/MuscleSearch.tsx`、`src/components/atlas/atlas-views.data.ts`、`src/features/muscles/index.ts`、`tests/e2e/muscle-atlas.spec.ts`。
  - 实测（2026-12-02）：`atlas-views.test.ts` **8 条** + e2e **3 条**绿；`/muscles/atlas` 单页 **111 kB**、零新依赖；搜索 `?focus` 可分享，reduced-motion 直接切面。信息卡按真实 mock 数据标「浅层」（不照 docs 示例写「深层」）。

- [x] **M9-8 3D 资产管线（一次性，脚本化）** — 把 Z-Anatomy 的 306 MB Blender 模板，变成 60 块的轻量 GLB。
  - 做法：
    - 装 Blender（`winget install --id BlenderFoundation.Blender --accept-package-agreements --accept-source-agreements`，5.3.0）——**装之前先跟你报一声**；模型包 `Z-Anatomy.zip`（86 MB，含 `Startup.blend`）放 `.cache/`，不提交进仓库。
    - `scripts/atlas-export.py`（bpy，无头模式 `blender -b --python`）：读 `.blend`，按 TA2 名 / 对象名把 60 块挑出来；一头多头的（肱二头、肱三头、股四头、腓肠肌、三角肌、斜方肌、胸大肌、股二头、尺侧腕屈肌）合并成一个对象；decimate 到每块 2–4k 三角面；**每块肌肉一个 node**（不整体合并，否则单块高亮做不到）；导出 `public/models/muscles.glb` + 生成 `atlas-nodes.json`（slug ↔ node 名 ↔ 包围盒中心 / 半径）。
    - 映射表 `docs/atlas-mapping.md`：60 块逐行写「命中 / 由哪几个子网格合并 / 缺失」，缺失的写清为什么。
  - 实测（2026-12-02）：Blender **4.5.15 便携版**解压到 `.cache/blender/bin`（不走 winget、不装系统）；`scripts/atlas-export.py --inspect --list` 导出 4569 个对象清单；`.cache/blender/build-map.mjs` 按 60 个 `nameEn` 归一化匹配 → **60/60**（`external/internal oblique` 的对象真名带 abdominal；竖脊肌按 iliocostalis/longissimus/spinalis 三条合并）；`--max-tris 1400` 导出 `public/models/muscles.glb` **2,443,548 B / 60 节点 / 106,077 三角面**，sidecar `muscles-nodes.json` 60 节点、无 0 面。
  - **踩坑**：① Blender 的 `-b` 输出重定向到 Windows 文件是 UTF-16LE 且被 `[:2000]` 截断 → 改成 `--list` 直接写 UTF-8；② `object.join()` 以 0 面对象当 active 会把其余对象丢光（biceps-brachii 首项是 `.j` 占位）→ 以面数最多的对象当 active；③ join 后原对象残留会让 GLB 多出 164 个节点、体积 15.8 MB → 导出前删掉不在 `exported` 里的网格。
  - **偏差**：没有另写 `docs/atlas-mapping.md`（`scripts/atlas-map.json` + `.cache/blender/map-report.txt` 已是逐块清单）；sidecar 里个别节点按 ngon 计数会略超 1400（最大 4714），GLB 实际三角面 106k。
  - 边界：本步只产资产，不改前端；模型与导出物**不进共享 JS 预算**；Blender 只在这一步用，不是运行时依赖。
  - 文件：`scripts/atlas-export.py`、`docs/atlas-mapping.md`、`public/models/muscles.glb`、`public/models/atlas-nodes.json`。

- [x] **M9-9 3D 视图（Three.js，懒加载）** — 点「看 3D」才下载模型；选中一块，相机转过去、只亮这一块。
  - 做法：
    - `src/features/muscles/Muscle3DViewer.tsx`（client）：`import("three")` + `GLTFLoader` 动态加载；GLB 首次点「看 3D」才 `fetch`（带进度条，失败可重试）；自写指针拖拽 + 惯性（不引 OrbitControls，省 10 kB）；`prefers-reduced-motion` 下不自动转、只切视角。
    - 自动转向：读 `atlas-nodes.json` 的包围盒中心，计算 yaw / pitch 并用 400ms 插值；高亮：命中 mesh 材质换 accent + emissive 微亮，其余降到 0.15 透明度；点画布上的肌肉可反选列表（raycaster）。
    - 无 WebGL / 加载失败 → 渲染 `MuscleAtlasViewer`（M9-7 的 SVG 壳），高亮降肌群级并提示。
    - 预算：`budgets.json` 增 `atlasRouteKb: 360`；`/muscles/atlas` 路由预算从 240 提到 360（共享仍 115）。
  - 实测（2026-12-02）：`Muscle3DViewer.tsx` 点按钮才 `import("three")` + `GLTFLoader`；GLB 高亮用节点名（导出时已重命名为 slug），目标材质 emissive、其余 0.12 透明；包围盒只取目标对象，相机正对目标；指针拖动 + 方向键 + 自动旋转（`prefers-reduced-motion` 停转）；失败/无 WebGL 给 `data-muscle-3d-unsupported` 人话。
  - `npm run build` 后 `/muscles/atlas` 首屏 **111 kB**（three 在动态 chunk，不进首屏预算）、共享 **103 kB**；`check:budget` 绿；`npm run lint` / `npx tsc --noEmit` 绿。
  - `tests/e2e/muscle-atlas-3d.spec.ts` **2 passed**：首屏 0 次 GLB 请求、点开后恰好 1 次且 `<canvas>` 出现；`getContext("webgl")` 被禁时 `data-muscle-3d-unsupported="true"`、不白屏。
  - **偏差**：① 没有 400ms yaw/pitch 插值（直接对准 + 自动转，先要能看）；② 没做 raycast 反选列表；③ 没做下载进度条（按钮上写「首次约 2 MB」）；④ 没读 sidecar 包围盒（运行时从目标网格算，少一份数据契约）。
  - 边界：不做解剖编辑、不做剖面/图层剥离、不做多模型对比；iOS 上先测内存与发热，超 4 MB 或掉帧就降面数。
  - 文件：`src/features/muscles/Muscle3DViewer.tsx`、`src/app/muscles/atlas/page.tsx`、`budgets.json`、`tests/e2e/muscle-atlas-3d.spec.ts`。

- [x] **M9-10 许可、回退与 3D 收口** — 把「能用」变成「敢发」。
  - 做法：`/terms` 增「数据与素材出处」（Z-Anatomy CC BY-SA 4.0 + BodyParts3D 署名，字符串照抄 docs/27 §8.1）；README 记一笔；`check-budget.mjs` 增资产体积检查（`atlasAssetMb: 4`）；`docs/29-observability.md` 不变，3D 的性能读数写进 `docs/31` 或 `docs/24`。
  - 实测（2026-12-02）：`/terms` 新增「三维模型从哪来」段（Z-Anatomy 链接、CC BY-SA 4.0、衍生 GLB 同许可、非医学判断）；`budgets.json` 增 `atlasAssetMb: 4`，`check-budget.mjs` 读 `public/models/muscles.glb` 并打印 `三维模型 2.33 MB（预算 4 MB）`，缺失/超限都 exit 1，构建后实测绿；README 增「三维模型怎么再生成」五步；缺 WebGL 的 e2e 已绿（见 M9-9）。

- [x] **M9-11 整体化 3D 解剖台（v2，替换 M9-9 的只看单块的版本）** — 用户 2026-12-03 反馈「示意图简陋、要真人体 + 高光 + 视角」；M9-9 的视图只框住目标肌肉、全身被裁掉，体验不合格。
  - 资产重做：`scripts/atlas-export-v2.py` 在 60 块肌肉之外导出**完整人体外壳**（242 块 Skin 区域焊成 `BodySurface`，另 `BodyNails` / `BodyHair` / `EyeSclera` / `EyeIris`），每块肌肉单独成节点、名字就是 slug；`--max-tris 4000`、Draco level 6。产出 `public/models/muscles.glb` **1.25 MB / 306,540 三角面 / 65 节点**（v1 是 2.44 MB、只有肌肉）。节点清单 `public/models/muscles-nodes.json` 升到 v2，带每块肌肉的 center/size（glTF Y-up、米制、脚底 y=0）。
  - 新内核 `src/features/muscles/atlas-3d-engine.ts`：OrbitControls（阻尼、禁平移、0.35–8 m）+ 三档模式 `skin / xray / muscles`（皮肤透明度指数过渡、透视时皮肤偏冷白、肌肉模式隐藏外壳与眼球）；选中 = accent 材质（暗红橙 + 低 emissive 呼吸）+ 其余肌肉 0.2 透明；相机按选中肌肉包围球自动选正/背面并 680ms 缓动，`setView` 只改观察方向、**不丢选中**；悬停 raycast（55ms 节流）与点选回写 `?focus=`；`project(slug)` / `getBounds(slug)` 留给以后的器械、动作卡、个人数据浮层；`dispose` 全量释放。
  - 组件 `src/features/muscles/MuscleAtlas3D.tsx`：滚动进入视口才 `import()` three 并请求 GLB（进度条 MB）、皮肤/透视/肌肉 + 正面/背面/左视/右视 + 自转/复位/全屏、`prefers-reduced-motion` 下相机瞬移且不自动转、无 WebGL / 加载失败给 `data-atlas-3d-phase` 兜底文案。
  - 页面 `src/app/muscles/atlas/page.tsx` 重排：搜索 → 左信息卡 + 三视图（位置示意，保留作 2D fallback）→ 右 sticky 三维解剖台；删掉旧的 `Muscle3DViewer.tsx`（已无引用）。
  - 实测（2026-12-03，Edge + Playwright）：`/muscles/atlas` 首屏 **114 kB**（共享 101 kB），three 仍在动态 chunk；`三维模型 1.25 MB（预算 4 MB）`；`npm run lint` / `typecheck` / `build` / `check:budget` 绿；`tests/e2e/muscle-atlas-3d.spec.ts` **3 passed**（手机首屏 0 次 GLB 请求、滚动进入后恰好 1 次且 `ready`；禁 WebGL → `unsupported`；`?focus=` 选中 + 切模式不丢、清除后回 `/muscles/atlas`）。
  - 竖屏与暗色也验过（2026-12-03）：390x844 下控制条折成两行、舞台 624px、矩形肌选中不切边（`focusDistanceFor` 取 `min(垂直, 水平)` 视角 + 20cm 上下文）；`colorScheme: dark` 下玻璃人 + 高光对比更清楚。
  - **一个坑（2026-12-04 复现并定位）**：dev server 开着的时候跑 `npm run build`，会抢写同一个 `.next`，把 dev 的 webpack runtime 指向已被替换的 chunk；症状是整站 500 Fatal「Cannot read properties of undefined (reading 'call')」、日志里 `Cannot find module './897.js'`，连根布局都画不出来（不是布局代码坏了）。修法：停掉 dev（和残留的 `next start`）→ 删 `.next` → 重启 `npm run dev -- --port 3011`。要同时跑构建就先停 dev，或用独立 `distDir`。另：改完 `atlas-3d-engine.ts` 后 dev 的 SWC 缓存也可能卡在旧的语法错误上（CSS 整块 404、stage 高度塌陷），同样靠重启 dev 解决。
  - 文件：`scripts/atlas-export-v2.py`、`src/features/muscles/atlas-3d-engine.ts`、`src/features/muscles/MuscleAtlas3D.tsx`、`src/app/muscles/atlas/page.tsx`、`public/models/muscles.glb`、`public/models/muscles-nodes.json`、`public/models/draco/*`、`tests/e2e/muscle-atlas-3d.spec.ts`、`eslint.config.mjs`（忽略 Draco 与 `.agents/**`）。

- [x] **M9-13 搜索整组 / 中性外观 / 骨架接口（2026-12-05，用户四项反馈）** — 用户要求：①输入肌肉名或锻炼部位都能高亮；②人物改中性、去掉性器官；③排查易错 bug；④给模型装可活动骨架，供以后「选动作 → 演示标准动作」。
  - 搜索（①）：`src/features/muscles/MuscleSearch.tsx` 增部位别名表 `GROUP_ALIASES`（背/胸/腿/核心/臂/肩/臀/小腿 + 英文别名）与 `matchGroupQueries()`；结果区先给一行「部位 · 背 10 块一起高亮」，Enter 时若有精确匹配的肌肉名就走单块、否则走整组；搜索框下常驻 8 个部位 chip（`data-muscle-group`）。状态进 URL：`?group=<id>`（整组）与 `?focus=<slug>`（单块）互斥，`page.tsx` 用 `MUSCLE_GROUPS.find(...)` 校验后收窄类型；信息卡在整组时列出该组肌肉（`data-group-muscle`），点单块切回 `?focus=`。
  - 中性外观（②）：不在 242 块皮肤拼壳上删面补洞（试过：夹平无效、删面 `holes_fill` 只补 129 面留下破洞），改成**加法覆盖**——导出时生成一条闭合的运动短裤 `BodyBriefs`（6 圈椭圆环 + 上下扇面封口，深灰蓝 `0x2f3a45`）套在骨盆外。资产 `public/models/muscles.glb` 1.53 MB / 60 肌肉 + 6 外壳节点。
  - 骨架（④）：`atlas-export-v3.py` 建 22 根骨（pelvis→spine_01..03→neck→head，clavicle/upperarm/forearm/hand、thigh/shin/foot/toe 各左右），glTF 带 skin + `inverseBindMatrices`；引擎暴露 `listBones()` / `setPose(eulerXYZ)` / `clearPose()`，骨骼键统一 `replace(/[^a-z0-9]/g,"")`（three 会把 `thigh.l` 洗成 `thighl`）。**诚实边界**：自动权重在这套「242 块拼壳 + 双层皮肤」上不成立——bone heat 失败、距离权重在大角度把骨盆/大腿撕开，因此 UI **暂不暴露「动作」按钮**；接口与骨骼保留，等换成单一壳网格或专业 rig（Mixamo 类）再接逐帧关键帧。
  - bug 排查（③）：① GLB 带 `COLOR_0/COLOR_1` 让 three 打开 `vertexColors` → 皮肤发土（导出加 `export_vertex_color="NONE"`）；② 网格绕序反向、原靠 glTF `doubleSided` 掩盖 → 换自定义材质后整个人被背面剔除（所有外壳材质加 `side: DoubleSide`，并保留 `innerSkinMaterial` 填针孔）；③ `BodyBriefs.001` 被导出成 `BodyBriefs001`，旧匹配不命中被当成肌肉（节点名统一 `replace(/[._-]?\d+$/,"")` 归一化）；④ 带骨架后 `Box3.setFromObject` 把骨骼算进包围盒（读到 3.407 m），改为累加 BodySurface 各 mesh 的 `geometry.boundingBox`；⑤ 骨骼键与 three 的 sanitize 名不一致导致 `setPose` 0/6 命中（归一化后 6/6）。
  - 读数：`npm run lint` / `typecheck` / `build` 绿；`check:budget` → 共享 101.0/115 kB、三维模型 1.53/4 MB、最大路由 218.8/240 kB；`tests/e2e/muscle-atlas-3d.spec.ts` **5 passed**（新增：部位回车整组、chip 整组→单块切换）。
  - 一个反复踩的坑：改完 `atlas-3d-engine.ts` 后 dev 的 `.next` 会坏（整站 500 / `MODULE_NOT_FOUND`），必须重启 dev（脚本 `.cache/restart-dev.ps1`：杀 3011 → 删 `.next` → 重启 → 轮询 200）。另外含中文的 ts/tsx 绝不能用 PowerShell 管道回写（会转成 GBK 乱码），只用 edit/write。

- [x] **M9-14 去掉人体外壳，只留肌肉层 + 接入契约（2026-12-07，用户：「不用人体皮肤了……为接入网页端开始做准备」）**
  - 资产：`scripts/atlas-export-v3.py --no-body --rig` 重导出，只有 60 个肌肉节点（不再有 `BodySurface` / `BodyBriefs` / `BodyNails` / `BodyHair` / `EyeSclera` / `EyeIris`），仍带 22 根骨骼。产物 `public/models/muscles.glb` **1,259,968 B / 228,977 三角面 / 60 节点**，sidecar `muscles-nodes.json` 14,486 B（`body {}`）。
  - 引擎 `atlas-3d-engine.ts` 删掉整条皮肤链路：三平面皮肤 shader（`addSkinDetail`）、skin/innerSkin/briefs/nail/hair/sclera/iris 六套材质、`bodyMeshes` / `innerSkins` / `bodySurfaceMeshes`、`AtlasMode` / `setMode` / `setModeInternal` / ghost 渐变、以及依赖 `mode` 的拾取守卫；`applyVisibility()` 简化成 `shadowOnGround()`。取景改为「所有肌肉几何体并集」：`bodyHeight = max(ySpan,1) * 1.06`，接触阴影落在 `bodyBounds.min.y + 0.002`（肌肉层没有脚踝以下网格，否则像浮空）。`data-atlas-3d-mode` 固定为 `muscles`。
  - 组件 `MuscleAtlas3D.tsx` 删掉「皮肤/透视/肌肉」三档开关与「动作」按钮；新增三个接入用 props：`onSelect?(slug | null)`（给了就完全交给外部，不写地址栏）、`height?: string`（默认 `clamp(460px, 74vh, 780px)`）、`className?: string`。整页版行为不变，嵌入版可只用一个受控 state。
  - 文案：`src/app/muscles/atlas/page.tsx` 的标题、description、底部说明全部去掉「皮肤/透视」说法，改为「三维肌肉层」+「1.20 MB / 22.9 万三角面 / 仍带 22 根骨骼」。
  - 接入文档：新增 `docs/32-atlas-embed.md`——props 表、`?focus=` / `?group=` 状态契约、引擎 API（`setFocus` / `setHighlight` / `project` / `getBounds` / `listBones`）、资产与节点约定、重生成命令、性能预算、以及三条已知边界（无皮肤、骨骼权重不可用于动作演示、悬停仅桌面）。
  - 读数（2026-12-07）：`npm run lint` / `typecheck` / `build` 绿，`/muscles/atlas` 首屏 **117 kB**、共享 **101 kB**；`check:budget` → 共享 101.0/115 kB、三维模型 **1.20/4 MB**、最大路由 220.3/240 kB；`tests/e2e/muscle-atlas-3d.spec.ts` 重写为 **5 passed**（手机首屏 0 次 GLB / 禁 WebGL 兜底 / `?focus=` 换视角不丢 / 输入「背」回车整组 / chip 整组且页面上不再有 `data-atlas-3d-mode-button`）。
  - 视觉验收：桌面 1440x1000、手机 390x844 截图（`D:\exercise\.shots\deliver-desktop-skin.png`、`deliver-desktop-group.png`、`deliver-mobile.png`），0 pageerror；整副肌肉层占满画布、背 10 块整组高亮、无皮肤残留。
  - 详情页接入（2026-12-07）：新增 `MuscleDetailViewer`（受控 `selectedSlug` + `onSelect` 跳对应详情页、`keepBodyInFrame` 保留全身视角），嵌到 `/muscles/[slug]` 头部下方；`tests/e2e/muscle-detail-3d.spec.ts` 断言滚动前 0 次 GLB、滚进视口后恰好 1 次且 `data-atlas-3d-focus="latissimus-dorsi"`、嵌入区没有「清除选中」按钮（1 passed）。

- [ ] **M9-12 用户所选 P1 项**（占位）— 每项开工前补小程序级施工说明；涉及新表的先出 SQL 给用户跑。

### M10 收尾（交接）

- [x] **M10-1 全量体检** — `verify` → `build` → `check:budget` → `npx playwright test` → `npm run bench`（只读档）；读数与 M5-0 基线并列。
  - 实测（2026-12-09 复检）：`verify` 绿 **624 passed / 60 files**；`build` 绿（共享 **103 kB / gzip 101.0 kB**、最大路由 **226 kB**）；`check:budget` 绿（外链 0、GLB **1.20 MB**）；`npx playwright test` **107 passed / 5 skipped（exit 0）**；压测复测见 [docs/30](30-bench.md) §10（2026-12-08，S6/S7 写场景）。
  - 与基线对比：单测 507→624（+117）；e2e 84→107（+23）；共享 JS 103→101 kB（gzip）；最大路由 210.4→226 kB（3D 图谱与日志页，仍在 240 内）。
  - 偏差：`npm run bench` 不是单条命令，实际用 `bench:load`（需 `.env.bench.local`）；本轮已清空压测数据，复跑要先 seed。

- [x] **M10-2 文档收口** — 新建 `docs/31-phase3-summary.md`（做到哪/读数/九个坑/下一步）；README 进度表更新；docs/17 重排（把阶段三做掉的移出）；docs/24 补外链预算；docs/15 补本轮手工清单。
  - 实测：`docs/31` 已写（五条线/总账/九坑/欠账/验收 14 条/接手路径）；README 命令表加 `bench:*`、进度表补 M5–M10 六行并改掉「未挂登录」的过期段；`docs/17` #37 改已完成、新增 #39–#42；`docs/24` 补外链脚本与 GLB 预算；`docs/15` 补三条手工操作。
  - 验收：只看 docs 能接手；过期数字全部改掉。2026-12-09 又把 docs/31 的总账/欠账/坑位补到 M9 P0 收口后的读数（624/107/226 kB）。

- [x] **M10-3 交接验收** — 按 docs/27 §9 的总验收表逐条打勾；未达标的写「差在哪、何时补」。
  - 实测（2026-12-09）：14 条里 **13 条达成**；#6「写 p95 ≤800 ms」未达成（跨洲 RTT 地板 360 ms，2026-12-08 S6 c10 p50 695 ms 但 9.9% 错误率来自限流/争用）；#9「云端 30 条种子逐字段一致」已在 2026-12-05 用 `exercise_records` / `exercise_summary` 人工对账通过（见 docs/30 §9）；其余以单测/e2e/体积预算/压测读数留证。
  - 验收：14 条全勾或有明确欠账 —— 以「13 ✅ + 1 条写明差在哪」收口。

## 2. 公共接口与数据流变化

**适配器契约（`src/data/adapters/journal-adapter.ts`）新增**

```ts
listWorkoutsPage(opts: { limit: number; offset: number; since?: string }): Promise<WorkoutLog[]>;
listDietEntriesPage(opts: { limit: number; offset: number; since?: string }): Promise<DietLogEntry[]>;
listExerciseRecords(exerciseId: string): Promise<ExerciseRecord[]>;
listExerciseSummary(): Promise<ExerciseSummaryRow[]>;
```

- `listWorkouts()` / `listDietEntries()` 保留，语义改为「全量，仅供导出/合并/迁移」，页面不再直接调用。
- `createWorkout` / `updateWorkout` / `clearJournal` 的**签名不变**，只有远程实现内部换成 RPC。

**仓储出口（`src/data/repositories/journal.ts`）** 增同名转发；页面只认这一层，不直接 import 适配器。

**遥测（`src/lib/telemetry.ts`）**

```ts
timed<T>(kind: SpanKind, label: string, fn: () => Promise<T>): Promise<T>;
recordSpan(span: Omit<Span, "id" | "at">): void;
recordTelemetryError(label: string, error: unknown): void;
snapshotTelemetry(): { spans: Span[]; errors: Span[]; aggregate: Aggregate[]; meta: Meta };
subscribeTelemetry(fn: () => void): () => void;
resetTelemetry(): void;
```

**缓存（`src/data/cache/query-cache.ts`）**

```ts
cachedQuery<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T>;
invalidateQuery(prefix: string): void;
resetQueryCache(): void;
```

**登录动作（`src/features/account/auth-actions.ts`）**

```ts
sendEmailOtp(email: string): Promise<void>;
verifyEmailOtp(email: string, token: string): Promise<void>;
signInWithPassword(email: string, password: string): Promise<void>;
setPassword(password: string): Promise<void>;
```

**数据库 RPC（`supabase/migrations/0002_phase3.sql`）**

```sql
save_workout(p_workout jsonb, p_sets jsonb) returns jsonb   -- {"status":"ok","revision":n} | {"status":"conflict"}
save_routine(p_routine jsonb, p_items jsonb) returns jsonb  -- 同上
clear_journal() returns void
exercise_records(p_exercise_id text) returns table(...)
exercise_summary() returns table(...)
```

全部 `security invoker` + `grant execute to authenticated` + `revoke from anon`。

**新增路由**：`/diagnostics`（客户端页，`robots: noindex`，不进主导航）。

**存储**：本地 localStorage 结构不变（`exercise.journal.v2`）；遥测只在内存。

## 3. 失败模式与兜底

| 场景 | 兜底 |
|---|---|
| 遥测缓冲区满 | 丢最旧 span；错误缓冲独立 50 条，不被成功请求挤掉 |
| 遥测自身抛错 | 内部 try/catch 吞掉并 `console.warn` 一次，绝不影响业务 |
| Sentry loader 被拦/加载失败 | 页面照常；错误仍进自有探针；不重试、不弹窗 |
| 诊断页导出被浏览器拦 | 退化为「复制到剪贴板」按钮 |
| 分页时数据被别处删改 | 排序加 `id` 兜底，翻页不重复不遗漏；总数允许略旧 |
| 缓存导致「刚写的没显示」 | 写后按前缀立即失效；切模式/退出/导入清空 |
| RPC 冲突（revision 不匹配） | 返回 `null`，UI 文案沿用「记录不在了或已被别的设备改过」 |
| RPC 报错 | 走 `fail()` 人话，断网仍是 `TransportFailure` 进队列 |
| 导入第 N 批失败 | 继续后续批次，汇总失败 id 后抛诚实文案；不宣称事务 |
| 验证码错误/过期 | 就地提示 + 60 秒后可重发；不清空已输入邮箱 |
| 密码错误 | 统一「邮箱或密码不对」（不泄露哪个错）；连续失败依赖 Supabase 限流 |
| 刷新 token 并发 | `navigator.locks` + in-flight Promise 单飞；失败不静默切本机 |
| 压测触发 429 | 单独归类为「限流点」，报告写清并发数与时间；不当作系统崩溃 |
| bench 数据没清干净 | 打印可手跑 SQL；下次 seed 前先按前缀清 |

## 4. 已确认假设

1. 阶段三**先 M5 后 M6**：没有探针的优化无法验收；M7/M8 可并行；M9 等用户定案。
2. 可观测性**双层**：自有探针为主（离线/诊断/导出），Sentry 只收错误（loader 懒加载，不破 115 kB 预算）。
3. 第三方可观测性**允许直接接**（用户已拍板）；但钥匙（DSN/loader URL）由用户提供，缺省时功能退化而不是报错。
4. 压测**复用现有 Supabase 项目** + 专用 bench 账号 + `bench-` 前缀；`BENCH_SUPABASE_URL` 是切第二项目的逃生门（用户决定压测地点）。
5. 数据库 SQL **由本鱼写、用户执行**（用户已拍板）；本鱼不持有 service_role。
6. 登录落点：**验证码为主 + 可选密码**；魔法链接保留为兜底；Passkey 只评估。
7. 「减少登录消耗」的量化口径：有会话时导航期鉴权请求 = 0；刷新每小时 ≤1 次；常态化登录邮件数 0。
8. 分页默认 **50 条**；不做无限滚动、不预防性上虚拟列表。
9. 缓存只做「单飞 + 15 秒 TTL + 写后失效」，不引第三方数据层库。
10. 阶段二的过程纪律与验证习惯全部沿用（7 段式报告、红验证、`data-*` 钩子、不编造读数）。

## 5. 变更记录

| 日期 | 步骤 | 实际偏差 / 备注 |
|---|---|---|
| 2026-12-01 | 阶段三立项 | 方向报告与施工图落盘，等用户确认 M9 清单与三件拍板事项 |
