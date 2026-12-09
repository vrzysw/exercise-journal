# 29 · 可观测性（阶段三 M5）

> 目标不是「装一个监控」，而是让三个问题**当场能回答**：
> ① 刚才那次请求为什么慢？② 它慢在客户端还是服务端/网络？③ 报错时原始 code 是什么？
>
> 结论先说：**两条腿走路**。
> - **自有探针**（`src/lib/telemetry.ts`）负责「快不快、错在哪一步」，只留内存 + 当前标签页的 sessionStorage，离线可用、可导出，不依赖任何第三方。
> - **Sentry Loader** 只负责「页面崩了」的现场（且默认不启用，配了 `NEXT_PUBLIC_SENTRY_LOADER_URL` 才注入），不采性能样本、不装 `@sentry/nextjs`。

## 1. M5-0 基线读数（动手前后对照）

| 指标 | 阶段二收官（2026-12-01） | M5 完成（2026-12-02） | 说明 |
|---|---|---|---|
| 单测 | 507 / 42 文件 | **566 / 49 文件** | 新增 telemetry、代理、诊断、慢提示、Sentry 开关、跨页持久化 |
| 首屏共享 JS | 103 kB（预算 115） | **103 kB** | 遥测与诊断页都走路由 chunk，没进共享 |
| 最大路由 | 210.4 kB（/journal/*） | **213.0 kB**（/journal/*，预算 240） | 诊断页的按钮/表格没进日志页 |
| `/diagnostics` | — | **179.4 kB** | 含共享基线后的单页读数 |
| `/muscles/atlas` | — | **111 kB** | M9-7 三视图壳，零新依赖 |
| 外链脚本 | 未统计 | **0 条**（上限 2 条，单条声明 ≤3 kB） | `check:budget` 新增扫描 |
| e2e | 84 passed / 3 skipped | 见 §8（本轮加了 diagnostics / atlas / network-notice 三条） | 完整跑数记在 docs/31 |

基线命令（照抄即可）：

```bash
npm run verify            # lint → typecheck → check:data → test
npm run build && npm run check:budget
npx playwright test
```

## 2. 一条 span 长什么样

```ts
{
  seq: 42,                     // 进程内递增，跨页恢复后继续
  kind: "read",                // read | write | auth | sync | transfer | ui
  label: "remote.listWorkouts",// 「实现.方法」，能直接 grep 到来源
  ms: 312,                     // 整次调用的墙钟时间（含网络与 JSON 解析）
  ok: true,
  rows: 12,                    // 可选：返回行数（列表 length / 单对象 1）
  slow: false,                 // 是否 ≥ 该 kind 的阈值
  at: 1764600000000            // epoch ms
}
```

阈值（`SLOW_THRESHOLDS_MS`，改这里等于改产品口径）：

| kind | 阈值 | 为什么是这个数 |
|---|---|---|
| `read` | 800 ms | 列表/详情打开，超过 1 秒用户会以为没点上 |
| `write` | 1500 ms | 保存要等往返 + 乐观队列，1.5 秒内都还算「正常网络」 |
| `auth` | 1000 ms | 登录/刷新是前置阻塞，慢一点整页都卡 |
| `sync` | 1500 ms | 离线队列重放是后台动作，允许比前台宽松 |
| `transfer` | 5000 ms | 导出/导入本来就是大活 |
| `ui` | 4000 ms | 错误边界、页面级动作，只用来兜底 |

## 3. 埋点清单（每个 label 都能 grep 到）

| label 形状 | 来源 | kind 判定 |
|---|---|---|
| `remote.*` / `local.*` | `src/data/adapters/telemetry-proxy.ts` 的 `withTelemetry()` | `list/get/exportJournal/previewJournal` → read；`create/update/delete/restore/clear/import/merge` → write；`ensureSeeded` → ui |
| `ui` 报错（label = `context.where`） | `src/lib/report.ts` 的 `reportError()` | 固定 ui |

31 个方法由代理统一包住，**没有手写埋点**——新方法进契约就自动有读数，不存在「忘了埋」。

```bash
# 想确认某个 label 对应哪段代码：
grep -rn "withTelemetry" src/data/adapters
grep -rn "recordError" src
```

错误记录（`TelemetryError`）保留：`message / code / status / hint / stack（截 2000 字）/ count / at`。
**10 秒内同 label + 同 message + 同 code 合成一条并 count++**——重试风暴不会把有用的现场挤掉。

## 4. 诊断页 `/diagnostics`

- 入口：页脚不挂主导航，慢提示里的「看诊断」和直接输 URL 都能进。
- 四张状态卡：模式（本机/云端/未定）、同步队列（待同步/失败）、遥测开关、构建号。
- 聚合表：按 `kind + label`，`count / errors / p50 / p95 / max / errorRate`，按 p95 倒序，最多 30 行。
- 最近 20 次调用、最近 10 条错误。
- 三个按钮（都是 `data-diagnostics-*`）：**导出 JSON**、**暂停/恢复探针**、**清空读数**。

导出文件名：`diagnostics-YYYYMMDD-HHmmss.json`（本地时间），内容是：

```json
{ "kind": "exercise.diagnostics", "version": 1, "at": "...", "meta": { "buildId": "...", "mode": "remote", "url": "...", "userAgent": "..." }, "telemetry": { "spans": [], "errors": [], "aggregates": [] } }
```

### 跨页读数（为什么不是纯内存）

诊断页是独立路由，点过去时上一页的 JS 上下文已经没了；纯内存等于「永远是空表」。
所以：

- 每 250 ms 节流写一份到 **sessionStorage**（key `exercise.telemetry.v1`）；
- `pagehide` 时立刻落盘，不等节流；
- 新页面加载时接回 spans/errors（仍受 200 / 50 条上限）；
- **只写当前标签页**，关标签即没；不写 localStorage、不跨标签页、不上传。
- 坏数据（JSON 坏了 / 版本号不认识）当没存过，诊断页不白屏。
- 暂停探针 / 清空读数会同时删掉这份存储。

## 5. 慢提示（不打断）

- 判据：**每种 kind 末尾连续 3 次** `slow`（读写交替不打断各自段，见 `slowStreaks()`）。
- 出现一次正常读数就熄灭——提示不该比问题活得久。
- 30 分钟内最多亮一次（`NETWORK_NOTICE_COOLDOWN_MS`），只 `role="status"` 提示，不弹窗不遮罩。
- 文案带「最近一次 Y ms」和「看诊断」链接。

## 6. Sentry（默认关闭）

- 开关：`NEXT_PUBLIC_SENTRY_LOADER_URL`，只接受 **https**；没配就不注入任何脚本。
- 注入顺序：先 `window.sentryOnLoad`（init 回调），再 Loader 外链（`src/app/layout.tsx` 的 `<head>`）。
- 配置：`tracesSampleRate: 0`（性能由自有探针负责）、`sendDefaultPii: false`。
- 脱敏（`beforeSend`）：
  - 删 `event.user`、`request.cookies`；
  - URL 去掉 `?query`（登录 `?code=` 是一次性凭证）；
  - 序列化后再兜底扫 `sb-…` / `access_token` / `refresh_token`，**命中就丢弃整条事件**。
- 体积：Loader 是外链，不进 `app-build-manifest.json`；`scripts/check-budget.mjs` 会扫预渲染 HTML 里的 `<script src="https://…">`，条数上限 `budgets.json.externalScriptMax`（默认 2），单条声明 ≤ `externalScriptKb`（3 kB）。

验证（没 DSN 时也能验一半）：

```bash
# ① 不配 env：产物里零 sentry 引用
npm run build && npm run check:budget     # 外链脚本 0 条

# ② 配上假 URL：只验注入与记账，不验网络
$env:NEXT_PUBLIC_SENTRY_LOADER_URL="https://js.sentry-cdn.com/abc123.min.js"
npm run build && npm run check:budget     # 外链脚本 1 条

# ③ 真事件：配真 DSN 后 console 里 throw new Error("probe")
#    在 Sentry 后台确认事件里没有 email / sb- token（缺 DSN 时这一步记「待真机验证」）
```

## 7. 三条复现步骤（慢请求怎么抓）

1. DevTools → Network → 限速 **Slow 3G**（或离线再上线）；
2. 在 `/journal` 记一笔训练（写入）或刷新列表（读取）；
3. 打开 `/diagnostics`：看聚合表里对应 label 的 p95 是否越过阈值；点「导出 JSON」留现场。

## 8. 已知盲区（诚实边界）

- **服务端没接 Sentry**：Server Component / Route Handler 的错误仍走 error 边界 + 自有探针，Sentry 只收浏览器侧。
- **Loader 可能被拦**：广告拦截器/企业网关会拦 `js.sentry-cdn.com`；拦了就是少一条上报，不影响页面。
- **诊断页只在当前标签页**：换标签/换设备看不到上一份读数。
- **200 / 50 条环**：长时间跑会覆盖最早读数；要长期趋势得导出 JSON 或另建采集（阶段三不做）。
- **`auth` / `sync` 细分**：适配器方法已经算进 read/write；登录刷新与 outbox 重放的独立 span 在 M7 补（见 docs/28 M7-3）。
- **sessionStorage 在隐私模式/配额满**可能不可用：写入失败被吞掉，只影响跨页，不影响当页读数。
- **p95 是客户端口径**：含 DNS/TLS/排队/JSON 解析，不等于数据库耗时；数据库耗时看 M6 的 `EXPLAIN` 与压测（docs/30）。

## 9. 变更记录

- 2026-12-02：M5-1～M5-6 落地（内核、代理、结构化错误、诊断页、慢提示、Sentry 开关与外链预算），跨页读数改 sessionStorage；本文档随 M5-7 一起收口。
- 2026-12-09：Sentry **真机接通**——Vercel 配 `NEXT_PUBLIC_SENTRY_LOADER_URL` 并 Redeploy 后，线上 `<head>` 出现 loader（`js.sentry-cdn.com/c2231ac…min.js`）；用 Playwright 在线上页调 `Sentry.captureException(new Error("sentry-smoke-test from playwright"))`，抓到 `POST https://o4512571578712064.ingest.us.sentry.io/api/4512571600076800/envelope/`，事件已投递。
  - **代价**：loader 选中的 bundle 是 `bundle.tracing.replay.logs.metrics.min.js`，**295,360 B（未压缩）**。我们 `tracesSampleRate: 0`，不录 Replay / Logs / Metrics，这份体积是白带的。
  - **收口办法**：Sentry → Settings → Projects → exercise-journal，把 Replay、Logs、Metrics 三个开关关掉（留着 Error monitoring），loader 会自动换更小的 bundle；关完重新打开线上页，Network 里看 `browser.sentry-cdn.com/.../bundle.*.min.js` 的文件名不再带 `replay.logs.metrics` 即可。
  - 冒烟事件名为 `sentry-smoke-test from playwright`，看到可以直接 ignore/删除。
