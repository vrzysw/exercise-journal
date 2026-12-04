# 27 · 阶段三方向报告（讨论稿 v0.1）

> 这份文档回答三件事：**阶段二到底留下了哪些真问题**、**阶段三用哪几条主线解决**、**每条主线的关键决策和代价**。
> 施工步骤见 [28-phase3-steps.md](28-phase3-steps.md)；可观测性的实现细节见 [29-observability.md](29-observability.md)（M5 落盘）；压测读数见 [30-bench.md](30-bench.md)（M8 落盘）。
> 阶段二的交接见 [21-phase2-summary.md](21-phase2-summary.md)。

## 1. 结论先说

阶段二证明了**软件闭环能跑通**：登录、记训练/饮食/体重、改删、撤销、计划、趋势、导出导入、离线队列、PWA，线上可用，CI 全绿。
阶段三要证明的是另外四件事：**跑得快、坏得明白、登录不烦、扛得住**。

| 主线 | 一句话目标 | 关键读数 | 里程碑 |
|---|---|---|---|
| 可观测性 | 每一次数据请求都有耗时和结果留痕，慢在哪一眼看得见 | 诊断页可导出；慢请求占比；错误按「人话 + 云端原文」成对记录 | M5 |
| 数据层 | 读不再全表、写不再四次往返、导入不再逐条 | 读 p95、写 p95、单次保存往返数、1000 条列表首行时间 | M6 |
| 登录与会话 | 一次登录 ≤30 秒，打开应用 0 次鉴权请求 | 登录邮件数、导航期 `/auth/v1/*` 请求数、每小时刷新次数 | M7 |
| 压力测试 | 知道并发 1/10/50 时的真实读数与断点 | p50/p95/p99、错误率、吞吐、触发限流的并发点 | M8 |
| 产品线 | 把「能用」推到「愿意每天用」 | M9 定案清单逐项验收 | M9 |

**这一阶段不做的事**（先写死，免得到时候反复）：

- 不换框架、不换后端、不换包管理器；三层结构（`domain → data/repositories → features → app`）不动。
- 不做原生 App、不做桌面端；发布形态仍是 Web + PWA。
- **不做训练建议/自动加重**（docs/17 #18 的判断不变：那是产品定位问题，不是工程量问题）。
- 不引 TanStack Query / SWR / GraphQL / 状态管理库：现有 `useSyncExternalStore` + 仓储层够用，多一个依赖就多一层要维护的缓存语义。

## 2. 阶段二留下的七个真问题（带证据）

不是「我觉得」，是代码里能指到行的问题。

| # | 问题 | 证据 | 现在有多糟 | 阶段三怎么解 |
|---|---|---|---|---|
| 1 | **请求耗时完全不可见** | 全仓库没有一处 `performance.now()` 包数据调用；`src/lib/report.ts` 只被两个 error 边界调用（`src/app/error.tsx:30`、`src/app/global-error.tsx:21`） | 用户说「卡」，我们只能猜；不知道是 Supabase 慢、RLS 慢、还是自己多请求了几次 | M5 探针 + 诊断页 |
| 2 | **错误记录不成体系** | 数据层错误只在 `fail()` 里拼成人话抛给 UI（`remote-journal-adapter.ts` 的 `fail`），没有 code/status/表名的结构化留痕 | 同一个「同步失败」可能是 429、JWT 过期、RLS 拒绝，事后分不出来 | M5 结构化错误 + `reportError` 汇入 |
| 3 | **列表读全表** | `readWorkouts()` 只 `order(date desc)`，**无 limit**；`getJournalStore()` 用 `Promise.all` 并行读 workouts/body_metrics/diet_entries/routines **四张全量表**（342-372） | 记录到 1000 条时，每次进日志页都拉全部训练 + 全部组次；导出/合并还把四张表全拉一遍 | M6-2 分页 + 时间窗 |
| 4 | **一次保存四次往返** | `updateWorkout()` = `fetchWorkout` → `update(...).eq(revision)` → `delete workout_sets` → `insert sets`（464-499） | 乐观锁版本下每次保存 4 个 RTT；加上重试，弱网下用户能感到明显延迟 | M6-4 单 RPC 原子写 |
| 5 | **导入逐条写** | `importJournalText()` 先 `clearAll()` 再逐条 insert（workouts 走 `upsertWorkout`，body/diet/routines 逐条，routine 再 `saveRoutineItems`），失败 id 收集后抛错 | 1000 条记录 ≈ 2000+ 次请求，几十秒起步；中途断网会留下「清空了但没写完」 | M6-5 分批写 |
| 6 | **清空四次串行** | `clearAll()` 串行 4 次 delete（327-333），`clearJournal()` 相同 | 一次「删除全部」4 个 RTT；无原子性 | M6-4 单 RPC |
| 7 | **登录只有魔法链接** | `LoginForm.tsx` 只有 `signInWithOtp` + `emailRedirectTo`；没有验证码输入、没有密码、没有其他方式 | 必须「开邮箱 → 点链接 → 回浏览器」；QQ 个人邮箱约 30 封/小时（docs/17 #15） | M7 验证码 + 可选密码 |
| 8 | **没有压力测试** | `tests/e2e/perf.spec.ts` 只量 LCP/CLS/TBT；没有并发、吞吐、错误率、限流点的任何读数 | 不知道 Supabase 免费层在我们这种读写下能扛几路；也不知道 RLS 在大表上的代价 | M8 压测 |

> 第 8 条严格说是「缺能力」不是「有问题」，但它决定了 M5/M6 的改造有没有判据，所以也列进来。

## 3. 四条主线 + 一条产品线

```
M5 观测地基 ──► M6 数据层 ──► M7 登录与会话 ──► M8 压力测试 ──► M9 产品细化 ──► M10 收尾
   （先能看）      （再改快）      （再改顺）        （验证上限）      （用户定案）      （交接）
```

顺序不能反：**先有探针再改数据层**，否则「改快了」只是感觉；**先有压测再有结论**，否则 SLO 是编的。
M5/M6 有强依赖（M6-1 的 EXPLAIN 要用 M5 的慢请求样本指路），M7/M8 可以并行，M9 等用户定案。

## 4. 可观测性：为什么是「自有探针 + Sentry」两层

### 4.1 只接第三方的问题

- **广告拦截**：Sentry 的 CDN 域名在不少拦截列表里，真实用户里总有一部分收不到事件。
- **离线**：断网时第三方发不出去，可这恰恰是我们最想看的场景（离线队列、失败箱）。
- **隐私**：这是体重/体脂/饮食记录，属于健康数据。第三方 SDK 默认会带 URL、面包屑、设备信息，必须逐项脱敏，不能「接上再说」。
- **体积预算**：现在首屏共享 JS 约 103 kB，预算 115 kB，**只剩约 12 kB**。完整 Sentry SDK 一装就破。

### 4.2 只自建的问题

- 未捕获异常的**堆栈聚合、sourcemap 还原、跨设备归并、告警**，自己写一遍不值这个工。
- 服务端/构建期错误（RSC 边界）自己收不到。

### 4.3 分工

| 能力 | 自有探针（`src/lib/telemetry.ts`） | Sentry |
|---|---|---|
| 每个适配器方法的耗时/成功失败 | ✅ 全量、本地环缓冲 | ❌（不采 span，`tracesSampleRate: 0`） |
| 慢请求排行、P50/P95 | ✅ | ❌ |
| 断网/离线场景留痕 | ✅ | ❌ |
| 未捕获异常 + 堆栈 + release | 只留最近 50 条摘要 | ✅ |
| 跨设备/跨会话聚合、告警 | ❌ | ✅ |
| 诊断页导出（用户可发给我们） | ✅ | ❌ |

### 4.4 Sentry 怎么接才不破预算

用官方 **Loader Script**（不是 npm 完整 SDK）：把 loader 作为页面**第一个**脚本注入，它先捕获/缓冲早期错误，完整 SDK 只在真有事件时才加载。配置走 `window.sentryOnLoad`，在 SDK 初始化前生效。

具体约定：

1. 地址来自 `NEXT_PUBLIC_SENTRY_LOADER_URL`；**没配就不注入任何脚本**（本地开发默认不配）。
2. `tracesSampleRate: 0`——性能归自有探针，Sentry 只收错误，避免多一套采样语义。
3. `sendDefaultPii: false`；`beforeSend` 统一脱敏：删掉 `email`、`user`、`request.cookies`、任何 `sb-*` 值，URL 去 query，堆栈截断 2000 字符。
4. `release` 用现有构建号（`src/components/shell/BuildId.tsx` 那一套），这样「线上跑的是哪版」在 Sentry 里也能对上。
5. **预算守门补一条**：`scripts/check-budget.mjs` 现在只量 Next 自己的 chunk，量不到第三方 loader。M5-6 给它加一段「扫构建产物 HTML 里的外链 `<script src>`，清单 >2 条或总声明体积 >3 kB 就报红」，把「悄悄引一个 80 kB 的第三方」挡在 CI 里。
6. loader 被拦/加载失败：**页面照常**，错误仍进自有探针；不重试、不弹窗。

### 4.5 自有探针的数据形状

```ts
type SpanKind = "read" | "write" | "auth" | "sync" | "transfer" | "ui";

type Span = {
  id: string;          // 序号，不是 uuid（省体积）
  kind: SpanKind;
  label: string;       // 例如 "remote.listWorkouts" / "auth.init" / "outbox.replay"
  at: number;          // Date.now()
  ms: number;          // performance.now() 差值，保留 1 位小数
  ok: boolean;
  slow?: boolean;      // 超过阈值
  rows?: number;       // 读到/写入的行数（知道是「慢」还是「多」）
  status?: number;     // HTTP 状态（能从 PostgREST 错误里拿到时）
  code?: string;       // PostgREST 错误码（如 23514 / PGRST116）
  cached?: boolean;    // 命中缓存/单飞
  error?: string;      // describeError() 的人话，截断 200
};
```

- 环缓冲 **200 条**（满了丢最旧），错误另存最近 **50 条**（不被大量成功请求挤掉）。
- 聚合按 `kind + label` 出 `count / p50 / p95 / max / errorRate`。
- 阈值：读 **800ms**、写 **1500ms**、鉴权 **1000ms** 记为 `slow`。连续 3 次慢才在页面顶部提示「网络不太好」，单次慢不打扰。
- 导出：JSON 诊断包（含 buildId、模式、UA、平台、`navigator.connection` 粗粒度、最近 spans、错误、聚合表），**不含任何记录内容**。

### 4.6 记录什么、不记录什么

| 记录 | 不记录 |
|---|---|
| 适配器方法名、耗时、成功/失败 | 训练内容、体重数值、食物名、备注 |
| 行数、HTTP 状态、PostgREST code | email、access/refresh token、cookie |
| 是否命中缓存、队列重放第几次 | 完整 URL（含 query）、请求体 |
| 错误人话（`describeError`） | `stack` 超过 2000 字符的部分 |

### 4.7 开销与开关

- 每次 span 只做「读两个 `performance.now()` + 一个数组 push」，目标 **<1ms**。
- `NEXT_PUBLIC_TELEMETRY=off` 时全关（生产默认开，但只留环缓冲，不发网络）。
- 存储：v1 **只放内存**，刷新即清。理由：把 200 条 span 每次写 localStorage，配额和写入抖动都不划算；需要跨刷新时用诊断页的「导出」手动留档。

## 5. 数据层：先量再改，别凭感觉加索引

### 5.1 读：分页 + 时间窗 + 单飞

- `listWorkouts` 加 `{ limit, offset, since? }`，默认 **50** 条/页；列表页显示「共 N 条 · 已显示 M」+「加载更多」。
- 进度页（`/journal/progress`）与动作详情的「你的记录」改成**固定 12 周窗口**（`since`）；全时段最佳值改走聚合 RPC（5.4）。
- 单飞：同一 key 的并发读只发一次（两个组件同时挂载很常见），后到的复用同一个 Promise。
- 短缓存：列表读 **15 秒** TTL；任何写操作按前缀失效；切模式（本机↔云端）整体清空。**跨标签页不共享**（可接受，刷新即最新）。

### 5.2 写：一次 RPC，把「删子表 + 插子表」关进一个事务

`save_workout(p_workout jsonb, p_sets jsonb)`：

1. `update public.workouts set ... , revision = revision + 1 where owner_id = auth.uid() and id = ? and revision = ? returning revision`；
2. 影响 0 行 → 返回 `{"status":"conflict"}`（适配器照旧返回 `null`，UI 文案不变）；
3. `delete from workout_sets where owner_id = auth.uid() and workout_id = ?`；
4. `insert into workout_sets ... select * from jsonb_to_recordset(p_sets)`；
5. 返回 `{"status":"ok","revision":n}`。

`save_routine(p_routine jsonb, p_items jsonb)` 同构。
`clear_journal()`：一个函数里删 4 张主表（子表靠 `on delete cascade`）。

**为什么用 RPC 而不是让客户端「先删再插」**：现在是 4 个独立 HTTP 请求，中间任何一步失败都会留下「主表改了、子表还是旧的」。RPC 在数据库端就是一个事务，失败整体回滚。这是**正确性**收益，不只是速度。

**为什么不做子表 diff**：一次训练 3–20 组，全量替换的代价可忽略；diff 的逻辑复杂度和边界（position 重排、rpe 清空）反而是 bug 温床。

### 5.3 导入：分批，不假装原子

- 按表分批，每批 **100 条**：workouts → workout_sets → body_metrics → diet_entries → routines → routine_items。
- 1000 条记录从「约 2000+ 次请求」降到「约 12 次」，量级变化。
- 失败仍然收集 id 并抛「已清空云端，但有 N 条没写进去」，文案保持诚实——**不宣称事务**。
- 为什么不做「一个 RPC 全量导入」：payload 可能几百 KB，撞 PostgREST 请求体上限和超时；大事务还会长时间持锁。

### 5.4 聚合：别让浏览器算全量

- 新增 `exercise_records(p_exercise_id text)` RPC：返回该动作的 `最大重量 / 最佳单组容量 / 估算 1RM / 最近 N 次`（具体口径沿用 docs/22 的定义，SQL 里用 `max(weight_kg)`、按组算 `reps*weight`、Epley）。
- 进度页的「按动作汇总」改走 `exercise_summary()`（每动作一行），不再拉全部 workouts + sets 到浏览器算。
- 验收必须包含「口径与现有 `src/domain/progress.ts` 一致」的对照测试（同一份种子数据，浏览器算与 SQL 算结果一致）。

### 5.5 索引：先 EXPLAIN 再决定

现有 4 条（`0001_init.sql:130-133`）：`workouts(owner_id,date desc,created_at desc)`、`body_metrics(owner_id,date desc)`、`diet_entries(owner_id,date desc)`、`routines(owner_id,updated_at desc)`。`workout_sets` / `routine_items` 靠主键 `(owner_id, 父id, position)` 已经覆盖「按父取子」。

候选（**必须拿 `EXPLAIN (ANALYZE, BUFFERS)` 说话，不凭感觉加**）：

- `workout_sets(owner_id, exercise_id)`——按动作聚合/取纪录时会全表扫；
- `workouts(owner_id, date desc, created_at desc, id)`——分页稳定排序 + 将来 keyset 分页。

加索引的判据：1000 条以上数据、`Seq Scan` 出现在 `workout_sets` 或 `workouts`、且实际耗时 >50ms。加完必须重跑同一份 EXPLAIN 对比，数字写进 docs/29。

### 5.6 缓存的边界（写清楚，免得以后互相甩锅）

- 只缓存**读**，且只缓存列表/标签这类「允许旧 15 秒」的数据。
- 写成功后按前缀失效；`sync-engine` 重放成功也失效。
- 切模式、退出登录、导入/清空后**整体清空**。
- 单测用 `resetQueryCache()` 隔离，避免用例互相污染（和 `resetJournalAdapter()` 同一套路）。

### 5.7 不做什么

- 不引 `@tanstack/react-query`：我们要的只是「单飞 + 15 秒 TTL + 失效」，两百行够，引库要多背一套 API 和 devtools。
- 不做服务端取数（RSC 里查 Supabase）：登录态在浏览器 cookie，SSR 取数会把 token 带进服务端日志和缓存层，收益不值这个风险。
- 不做 GraphQL / 视图层聚合：PostgREST + 少量 RPC 已经够。

## 6. 登录与会话：一次登录 ≤30 秒，打开应用 0 请求

### 6.1 五种方式对比

| 方式 | 要邮件 | 要切 App | 登录请求数 | 账号恢复 | 结论 |
|---|---|---|---|---|---|
| 魔法链接（现状） | 1 封 | 要（开邮箱点链接） | 2 | 简单 | **保留为兜底** |
| 6 位验证码 | 1 封 | 不用切（同设备看邮箱） | 2 | 简单 | **主路径** |
| 邮箱 + 密码 | **0 封** | 不用 | 1 | 需先设置 | **增强路径（推荐常用设备设）** |
| Passkey（WebAuthn） | 0 | 不用 | 1 | 设备绑定，跨设备麻烦 | P2，先评估 |
| 第三方 OAuth | 0 | 要跳转 | 2–3 | 依赖第三方 | 进 docs/17 |

### 6.2 为什么验证码是主路径

Supabase 的邮箱 OTP 是**六位数字**：模板里加 `{{ .Token }}`，客户端调 `verifyOtp({ email, token, type: "email" })`。
对用户来说，从「开邮箱 → 找到邮件 → 点链接 → 等浏览器切回来」变成「开邮箱 → 记 6 位数字 → 回浏览器输入」，少两次上下文切换，手机上差别尤其明显。

**注意**：验证码不省邮件（还是 1 封），所以它解决的是「麻烦」，不解决「配额」。配额问题看 6.3。

### 6.3 密码：把常态化登录的邮件数降到 0

- 账号菜单新增「设置密码」（`supabase.auth.updateUser({ password })`），最短 8 位，不存任何本地哈希。
- 登录页加「用密码登录」入口（`signInWithPassword`）。
- **忘记密码不新增重置邮件**：用验证码登录后直接改密码。这样整条链路仍然只有「首次登录 1 封」。
- 风险与对冲：多一个凭据面 → 依赖 Supabase Auth 自带的登录限流；不做「密码提示」；不在前端日志里打印任何表单值。

### 6.4 会话：打开就是登录态

- access token 有效期 **3600 秒**（Supabase 默认），refresh token 长期。
- 启动路径已经是「`getSession()` 本地读 → 没有才 `getUser()`」，M7 把它变成**断言**而不是注释。
- **刷新单飞**：`navigator.locks`（不可用时退化为模块级 in-flight Promise），多标签页只刷一次，避免 refresh token 轮换互相踢掉。
- **刷新失败不静默降级**：现在失败会退回本机模式，用户看到的是「记录没了」。改成「登录已过期，重新登录」+ 一键重登，本机数据不动。
- 目标读数（e2e 直接数请求）：
  - 有本地会话且未过期时，启动 + 任意导航，`/auth/v1/*` 请求数 = **0**；
  - 过期后触发刷新，**每小时 ≤1 次**，多标签页并发只 1 次。

### 6.5 邮件配额这道坎（阶段三只降不根治）

现状：QQ 个人邮箱约 30 封/小时（docs/17 #15）。
阶段三：**常态化登录邮件数 → 0**（密码 + 长期会话），首次登录仍是 1 封。
不解决：发信生产化（自有域名 + SPF/DKIM/DMARC + 事务邮件服务）——这是外部条件，继续留在 docs/17，域名到位后换 SMTP/Resend，代码侧只换 Supabase 的 SMTP 配置，不改前端。

### 6.6 e2e 的登录消耗也要省

- `scripts/check-auth-state.mts`：先解出 access token 的 `exp`，**剩余 >10 分钟就不刷新**，只在快过期时才换 token（refresh token 一次一换，换一次少一次）。
- `cloud.spec.ts`：无登录态自动 skip 的规则不变；CI 里只在 `workflow_dispatch` / 夜间跑，普通 PR 不烧 refresh token。
- 写回规则不变（`test.afterEach` 写回 `tests/e2e/.auth/state.json`），这是阶段二踩过坑的地方。

## 7. 压力测试：先定义「什么叫扛得住」

### 7.1 环境决策

| 方案 | 隔离性 | 前置成本 | 网络真实性 | 结论 |
|---|---|---|---|---|
| A 复用主项目 + 专用 bench 账号 + `bench-` 前缀 | 中（同库不同行，RLS 天然隔离） | 低（建个账号） | 高（就是真实链路） | **选 A** |
| B 第二个 Supabase 项目 | 高 | 中（建项目、跑两份 SQL、换 env） | 高 | 逃生门：脚本参数化 `BENCH_SUPABASE_URL`，一旦发现污染/限流影响自己，切 B |
| C 本地 Supabase（Docker） | 高 | 高（Docker + 数据迁移） | 低（没有真实 RTT/限流） | 不用 |

选 A 的理由：我们要的是**真实网络 + 真实 RLS + 真实限流**的读数，B 和 C 都会把最想测的那部分替换掉。污染风险用「`bench-` 前缀 + 压测后按前缀删除 + 固定账号」控制。

### 7.2 场景

| 编号 | 场景 | 量什么 |
|---|---|---|
| S1 | 登录刷新（refresh token 换 access） | 鉴权链路耗时，决定「打开应用」成本 |
| S2 | 列表读：workouts 最近 50 条 | 读 p50/p95 |
| S3 | 单条读：一条训练 + 组次 | 小查询固定开销 |
| S4 | 写：新建训练 + 3 组 | 写 p50/p95 |
| S5 | 更新：带 revision 的原子保存 | RPC 前后对比 |
| S6 | 全量导出（四张表） | 最坏读 |
| S7 | 导入 100/1000 条 | 分批前后对比 |
| S8 | 离线队列重放 20 条 | 串行重放的真实耗时 |

并发档位：**1 / 10 / 50**，每档 30 秒（数据量档位 100 / 1000）。

### 7.3 SLO（首版目标，M8-0 基线后允许调整一次）

| 指标 | 目标 | 为什么是这个数 |
|---|---|---|
| 列表读 p95 | ≤ 400ms | 中国大陆 → Supabase 新加坡/东京，单查询 RTT 约 60–120ms，留 3–6× 余量 |
| 单条写 p95 | ≤ 800ms | 写要过 RLS + 触发器 + 子表替换 |
| 鉴权刷新 p95 | ≤ 600ms | 一次 token 交换 |
| 错误率 | ≤ 1% | 排除压测自己造的 429 后 |
| 1000 条长列表首行 | ≤ 1.5s | 本地/浏览器侧，不依赖云端 |
| 并发 10 时 p95 退化 | ≤ 2× 并发 1 | 超过说明有锁竞争或连接池瓶颈 |

> SLO 是**目标**不是现状。M8-0 先量基线，若基线已经超，就把目标写成「基线 ×1.2」，并在报告里写明为什么。**不许为了好看改口径**。

### 7.4 工具

- **Node 22 + 内置 fetch（undici）**：不引 k6（多一个二进制依赖、CI 上装起来麻烦），并发用 `Promise.all` + 信号量即可。
- **Playwright**：浏览器侧长列表，量首行渲染、加载更多、滚动 longtask。
- **SQL 侧**：`EXPLAIN (ANALYZE, BUFFERS)` + `pg_stat_statements`（Supabase 有），由用户执行后把输出贴回来，本鱼写进 docs/29/30。

### 7.5 数据与清理

- `scripts/seed-cloud.mts`：给 bench 账号灌 N 条（`bench-w-*`、`bench-b-*`、`bench-d-*`、`bench-r-*`），走真实 REST 接口（顺便就是一次写压测）。
- `scripts/clean-bench.mts`：按 `bench-` 前缀删除，跑完报告「删了多少行」。
- 兜底：清理脚本失败时给出 SQL（用户手动在 SQL Editor 跑），不留下「反正测完不管」的脏数据。

### 7.6 报告与守门

- 每次输出 `bench-<日期>.json` + Markdown 表（p50/p95/p99、错误率、吞吐、限流点）。
- 汇总进 [30-bench.md](30-bench.md)。
- CI：只 `workflow_dispatch`（可选夜间）；缺 secrets 直接 skip 并说明缺什么。
- **不拿压测数字当每次提交的硬门槛**（Supabase 网络会漂、免费层会有邻居效应），只做「相对基线退化 >50% 告警」。

## 8. 产品线：M9 候选池（等你定案）

你说「想加的功能很多，后续给定案」。这里先按「价值 × 成本 × 依赖」排一版，你圈哪些就做哪些。

| 编号 | 功能 | 解决什么 | 成本 | 依赖 | 建议 |
|---|---|---|---|---|---|
| P0-1 | 组间计时器 | 训练时不用另开计时 App | 中 | 纯前端 | **做** |
| P0-2 | 复制上次训练 / 再来一次 | 重复课表不用重填 | 低 | 现有数据层 | **做** |
| P0-3 | 一键重复昨天饮食 | 饮食记录最大摩擦点 | 低 | 现有数据层 | **做** |
| P0-4 | 周报（容量/频率/体重/围度） | 让数据变成反馈 | 中 | 现有数据层（可先用聚合 RPC） | **做** |
| P0-5 | PR 墙（破纪录历史） | 正反馈，已有破纪录标记 | 低 | 现有 `progress` | **做** |
| P0-6 | 空状态与首次引导 | 新用户不知道从哪开始 | 低 | 纯前端 | **做** |
| P0-7 | 可旋转 3D 肌肉图 + 搜索定位（**单块**高亮） | 查一块肌肉时，先看见它在身体哪、能怎么练 | 高 | Z-Anatomy 模型 + Blender 一次性导出 + Three.js 懒加载 + 单页预算例外 | **做**（2026-12-01 用户定案要单块） |
| P1-1 | 自动备份（docs/17 #12） | 云端数据有兜底 | 中高 | Supabase pg_cron / Edge Function + 存储桶 | 你定 |
| P1-2 | 训练历史版本（#13） | 改错了能回看 | 高 | 新表 `workout_history` | 你定 |
| P1-3 | 键盘快捷键 | 桌面端记一笔更快 | 低 | 纯前端 | 可做 |
| P1-4 | 数据搜索（按动作名/日期） | 记录多了找不到 | 中 | 分页之后 | 可做 |
| P2-1 | 多人协作（#16） | 教练/伙伴共享 | 高 | 成员表 + RLS 重写 | 暂不做 |
| P2-2 | 大陆可直连部署 | 大陆用户能用 | 高 | 域名 + 备案 + 托管 | 暂不做 |
| P2-3 | Passkey 登录 | 免邮箱、免密码 | 中 | 设备绑定/恢复策略 | 先评估 |

**建议**：M9 先做 P0 七项；P0-1～P0-6 都不新增表、不依赖外部条件，**P0-7（单块 3D）是冲刺项、排在 M9 最后**，前三步（壳 → 管线 → 视图）可以独立验收。P1 由你挑 1–2 项，P2 进 docs/17。

### 8.1 「立体肌肉图」冲刺方案（2026-12-01 定案：单块高亮）

你要的是**单块肌肉亮起来**，不是肌群色块。本鱼把两个开源模型都摸了一遍，证据如下：

| 来源 | 许可 | 覆盖情况 | 结论 |
|---|---|---|---|
| BodyParts3D 4.0（99% 网格，`isa_BP3D_4.0_obj_99.zip` 136 MB） | **CC BY 4.0**（官方许可页 2025-02-27 更新；署名字符串固定） | 60 块里 **41 块**按英文名精确命中；另 8 块可按「头 / 部」合并（胸大肌、三角肌、斜方肌、肱二头、肱三头、腓肠肌、股四头、股二头、尺侧腕屈肌）；**背阔肌、腹直肌、竖脊肌、多裂肌、腹内斜肌、腹横肌、腰方肌、锥状肌、肋间外肌 在部件表里找不到** | 许可最省事，但核心肌肉缺 9 块 → 单独用不够 |
| Z-Anatomy（Blender 模板，`Startup.blend` 306 MB） | **CC BY-SA 4.0**（模型资产 share-alike；应用代码不受影响） | TA2 结构表含背阔肌、腹直肌、竖脊肌、多裂肌、腰方肌、髂腰肌等 | **唯一能满足 60/60 的来源**；代价是装 Blender 做一次性导出 |

所以冲刺线定为：**Z-Anatomy → 抽 60 块肌肉 → 单个 GLB（每块一个 node）→ Three.js 懒加载视图**。

- **资产管线（一次性，不进运行时）**：装 Blender（winget `BlenderFoundation.Blender`）→ `scripts/atlas-export.py`（bpy）按 TA2 名挑 60 块、按肌肉合并「头 / 部」、decimate 到每块约 2–4k 三角面 → 导出 `public/models/muscles.glb`（预计 2–4 MB）→ 生成 `atlas-nodes.json`（slug ↔ node 名 ↔ 包围盒中心 / 半径）。
- **运行时**：`/muscles/atlas` 动态 `import("three")`；GLB 初始不下载，点「看 3D」或搜索选中后才 `fetch` + `GLTFLoader`（带进度条）；自动转向 = 相机对准该 node 包围盒中心（yaw / pitch 插值）；高亮 = 该 mesh 换 accent 材质 + 其余降到 0.15 透明度；点模型上的肌肉也能反选列表。
- **预算**：`/muscles/atlas` 单页 240 → **360 kB**（Three.js 约 150 kB gz + loader + 视图代码），共享仍是 115；GLB 不算 JS 预算，单独记「资产 ≤4 MB」。`budgets.json` 增 `atlasRouteKb: 360`、`atlasAssetMb: 4`，由 `check-budget.mjs` 一起守。
- **回退**：无 WebGL / `prefers-reduced-motion` / 加载失败 → 回到 SVG 三视图（M9-7 的壳），高亮降到肌群级并注明；键盘与屏幕阅读器始终走列表，不依赖画布。
- **许可**：GLB 是 Z-Anatomy 的衍生资产，按 **CC BY-SA 4.0** 发布；`/terms` 增「数据与素材出处」一节，写全 Z-Anatomy 与 BodyParts3D 的署名字符串；README 记一笔。
- **残余风险（诚实）**：Z-Anatomy 的网格是否真 60/60 齐全，要在 Blender 里实际数一遍；缺的块不硬编——卡片明写「该肌肉暂无 3D 网格」，用肌群高亮兜底。

## 9. 里程碑与总验收

| 里程碑 | 内容 | 完成标志 |
|---|---|---|
| M5 | 观测地基 | 诊断页能看到每次请求耗时；一次慢请求能复现并导出；Sentry DSN 缺省时零影响 |
| M6 | 数据层 | 列表分页；单次保存往返 ≤2；1000 条导入 ≤15 次请求；进度页不拉全表；EXPLAIN 前后对比在 docs/29 |
| M7 | 登录与会话 | 验证码登录可用；密码登录可用；有会话导航 0 次鉴权请求；刷新单飞有测试 |
| M8 | 压测 | 8 个场景 × 3 档并发的读数；SLO 对比表；限流点写清楚 |
| M9 | 产品细化 | 定案清单逐项验收；3D 视图能单块高亮、能回退、不破预算 |
| M10 | 收尾 | docs/31 总结 + README + docs/17 重排 + 全量 verify/e2e 绿 |

**总验收（全部满足才算阶段三完成）**

| # | 标准 | 验证方式 |
|---|---|---|
| 1 | 构建与静态检查全绿 | `npm run build`、`npm run lint` 0 error |
| 2 | 单测只增不减 | `npm run test`，新增 ≥60 条（探针/缓存/登录/分页） |
| 3 | e2e 全绿 | `npx playwright test`，新增诊断页/分页/登录/长列表用例 |
| 4 | 体积不破预算 | `npm run check:budget` ≤ 115/240 kB（`/muscles/atlas` 单列 ≤360 kB）；外链脚本 ≤ 3 kB；GLB ≤ 4 MB |
| 5 | 请求可观测 | 诊断页导出 JSON 含 spans/errors/聚合；脱敏用例通过 |
| 6 | 数据层读数达标 | 读 p95 ≤ 400ms、写 p95 ≤ 800ms（并发 1，M8-0 基线后确认） |
| 7 | 写路径收敛 | 单测计数 client：一次保存 ≤2 次往返（现状 4） |
| 8 | 导入收敛 | 1000 条 ≤15 次请求（现状按条数线性，约 2000+） |
| 9 | 登录读数达标 | 有会话导航 `/auth/v1/*` = 0；刷新每小时 ≤1 次 |
| 10 | 压测报告成文 | docs/30 有场景表、读数、限流点、结论 |
| 11 | 可交接 | docs/27–31 + docs/17 重排，只看文档能接手 |
| 12 | 3D 单块高亮 | `/muscles/atlas` 可旋转、搜索自动转向、选中一块就只亮这一块；60 块里能映射多少写清（缺的明示，不硬编） |
| 13 | 3D 预算 | 该页 JS ≤360 kB（共享仍 ≤115）；`muscles.glb` ≤4 MB 且首次不下载 |
| 14 | 3D 回退 | 禁用 WebGL / reduced-motion / 加载失败时回到 SVG 三视图，不白屏、不报错 |

> 施工图的逐步验收见 [28-phase3-steps.md](28-phase3-steps.md) §0；两张表必须始终一致，改一处就要改另一处。

## 10. 需要你做的事（六件，不阻塞 M5，但会卡 M6/M7/M8）

| # | 事 | 什么时候需要 | 给本鱼什么 |
|---|---|---|---|
| 1 | 在 Supabase SQL Editor 跑 `0002_phase3.sql`（本鱼写全文） | M6-1 开工前 | 跑完回一句「成功」，有报错贴原文 |
| 2 | 跑三组 `EXPLAIN (ANALYZE, BUFFERS)`（本鱼给 SQL） | M6-1 | 贴输出（可截图，文字更好） |
| 3 | Supabase → Auth → Email Templates：确认 OTP 模板含 `{{ .Token }}`，保留魔法链接变量 | M7-1 前 | 截图或「已确认」 |
| 4 | 建 Sentry 项目，把 Loader Script 地址给本鱼 | M5-6 | 一行 URL；本鱼写进 `.env.local` 与 Vercel |
| 5 | 在 Supabase Dashboard 建 bench 账号（Auto Confirm），把邮箱/密码放进 `.env.bench.local` | M8-0 | 邮箱 + 密码（本鱼不写进仓库、不进 git） |
| 6 | M9 定案：从第 8 节圈最终清单 | M9 开工前 | 一串编号（如 P0 全要 + P1-1） |

## 11. 诚实边界与风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 大陆网络直连 `*.vercel.app` 仍不可用 | M8 的读数不代表大陆普通用户 | 报告里标注「客户端所在网络」与 Supabase 区域；大陆部署仍留在 docs/17 #28 |
| Sentry loader 被广告拦截 | 部分错误收不到 | 自有探针兜底；报告里统计 loader 加载失败率（如果拿得到） |
| Supabase 免费层额度（DB 500MB / egress 5GB / 邮件少） | 压测会吃掉 egress | 1000 条档位限量、跑完清理、不 nightly 跑 |
| 共享项目压测可能触发 429 / 连接限流 | 读数出现大批错误 | 这是**结论**不是失败：把触发点写进报告；必要时切 B 项目 |
| 密码增加凭据面 | 暴力破解风险 | Supabase 登录限流 + 最短 8 位 + 不做密码提示；不记录任何表单值 |
| 分页改变 UX | 原有 e2e 与用户习惯都要改 | 「加载更多 + 总数」渐进式，默认 50 条；e2e 同步更新 |
| RPC `security invoker` 写错 → RLS 失效 | 越权风险 | 只写 invoker，不碰 `service_role`；双账号 e2e 加一条「RPC 也读不到别人的行」 |
| 缓存造成「刚记的没显示」 | 用户信任受损 | TTL 15 秒 + 写后立即失效 + 切模式清空；e2e 锁「保存后立刻可见」 |

## 12. 与 docs/17 的关系

- 阶段三**不新增隐性欠账**：凡是「因为缺 X 所以不做」的，当场写进 [17-backlog.md](17-backlog.md)（缺什么 + 到齐后怎么补）。
- #12 自动备份、#13 历史版本如果 M9 选入，就从「阻塞」移到「进行中」，并写清需要哪份 SQL。
- 发信生产化（#15）本阶段**不解决**，只在报告里写「常态化邮件数已降到 0，首次登录仍需 1 封」。

---

**待你拍板的三件事**（其余按本鱼建议执行）：

1. M9 最终清单（第 8 节，给编号即可）。
2. 密码登录是否默认展示（本鱼建议：展示，但首次仍走验证码；设置密码是可选动作）。
3. 压测数据量档位用 100 / 1000 还是只做 1000（本鱼建议：两档都做，100 档用于看并发曲线拐点）。
