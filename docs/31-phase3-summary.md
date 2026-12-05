# 阶段三总结：把「能看见、写得少、登得上、压得动」做成可交接的读数

> 阶段二结束时，这套东西已经能记训练、能上云、能离线排队；但它**说不清自己慢在哪**，
> 列表拉全表、一次保存四个来回、登录靠点邮件链接，而且从没被并发压过。
> 阶段三（M5–M10）只做一件事：把这些「说不清」逐条变成数字和守卫。
>
> 结论先说：**四条工程主线全部落地，产品线只做了 3D 图谱**（其余 P0 项按用户意愿后置）。
> 单测 507 → **621**；e2e 84 → **98**；首屏 103 → **101 kB**；写路径 4 次往返 → **2 次**；
> 导入 1000 条从「按条线性」→ **14 次请求**。跨洲 RTT 的锅没有被甩给数据库，但也没有被消除。

## 1. 做到哪：五条线

### M5 观测地基（先能看见）

- `src/lib/telemetry.ts`：`timed(kind,label,fn)` 记录 span（读/写/鉴权/同步/传输/UI 六档阈值），
  环缓冲 200 条、错误 50 条、10 秒去重；只留内存 + **sessionStorage**（跨页保留、关标签即没）；
  关掉探针时连 `performance.now()` 都不取。
- `telemetry-proxy.ts`：用 Proxy 套在适配器外，36 个方法自动埋点，label 形如 `remote.listWorkoutsPage`；
  `isRemoteJournal()` 从「对象 identity」改为布尔标记。
- `JournalDataError`：保留 PostgREST 的 `code/status/hint/table`，`fail()` 不再把错误拍平成一句话。
- `/diagnostics`：模式/队列/探针/构建号四张卡，聚合表（p50/p95/max/错误率）、最近 20 次调用、最近 10 条错误、
  一键导出 JSON（`diagnostics-YYYYMMDD-HHmmss.json`）。
- `NetworkNotice`：同一 kind 连续 3 次超阈值才提示，30 分钟节流，不弹窗。
- Sentry：**Loader Script** 懒加载，默认关闭；`sentryLoaderUrl()` 只认 https；
  `beforeSend` 删 user/cookies/query，命中 `sb-*`/`access_token` 即整条丢弃。
- 外链脚本进预算：`check-budget.mjs` 扫预渲染 HTML，`budgets.json` 里 `externalScriptMax: 2`、`externalScriptKb: 3`。

### M6 数据层（读少一点、写快一点）

- **分页**：`listWorkoutsPage` / `listDietEntriesPage`（契约 33→35 方法，后到 36），默认 50 条；
  列表带「加载更多」与读屏播报，长列表 1000 条首行 **420 ms**。
- **查询缓存**：15 秒 TTL + 同 key 单飞 + 写后失效 + 代数防「在途旧读回填」；`outbox:changed` 也清缓存。
- **写路径 RPC**：`save_workout` / `save_routine` / `clear_journal`；缺函数时按 `42883` / `PGRST202`
  自动回退旧写法。create **3→1**、update **4→2**（先读 revision 再单 RPC）、clear **4→1**。
- **导入分批**：每批 100 条、按表顺序写；服务端拒绝记整批 id 后继续，断网立刻抛。1000 条记录 **14 次请求**（验收线 15）。
- **聚合 RPC**：`exercise_records` / `exercise_summary`；动作详情与进度页不再拉全量训练。
  本机实现仍走 `domain/progress.ts` 同一份纯函数，口径不漂。
- **进度页（M6-6b）**：`listWorkoutDates()` 只取 `id,date` 数「次训练/周频」，相对力量改由
  `relativeStrengthFromSummary()` 计算。
- **索引**：复核 9 条既有索引，只补 `workout_sets(owner_id, exercise_id)`（0004）。
  已在云端 `verify-phase3.sql` 确认 5 个函数 + 该索引存在。

### M7 登录与会话（一次登录 ≤30 秒）

- 登录页两步：验证码（**6–10 位**，兼容 Supabase 的 8 位项目设置）与可选密码；密码面板在账号菜单。
- `refresh-guard.ts`：会话将到期才主动刷新（30 秒余量）、并发单飞、失败分类
  `ok/expired/offline/unknown`；被拒时**继续云端模式并挂「登录已过期」**，绝不静默切本机。
- `check:auth` 剩余 >10 分钟直接跳过刷新（refresh token 一次一换，不当消耗品）。
- `/auth/v1/*` 导航期 0 请求有 e2e 守门（需云端会话，本地自动 skip）。

### M8 压测（先知道上限在哪）

- `bench:seed` / `bench:clean` / `bench:load` 三个脚本；8 个场景（S1–S8），并发 1/10，写场景需 `--write`。
- 关键读数（2026-12-03，跨洲直连）：

  | 场景 | 并发 1 p50/p95 | 并发 10 p50/p95 |
  |---|---|---|
  | S1 第一页训练 | 377 / 2339 ms | 654 / 1236 ms |
  | S2 详情 | 962 / 1544 ms | 1130 / 1643 ms |
  | S6 新建训练 | 785 / 1137 ms | 1032 / 1399 ms（首轮 11.4% 4xx，未定性） |
  | S7 乐观锁更新 | 904 / 2256 ms | 1028 / 2025 ms（p99 3547 ms） |

- **单次往返地板 ≈ 360 ms**（1 行与 50 行都是 355–980 ms，五次样本）。读 p95 920–2339 ms
  对着 400 ms 的 SLO 全不达标，原因是跨洲网络不是数据库；把 SLO 拆成「RTT 预算 + DB 预算」写进 docs/30。
- 浏览器侧：1000 条首行 420 ms、加载更多 116 ms、longtask 54 ms；**不做虚拟化**。

### M9 产品线（只做了 3D 图谱）

- 搜索壳：`/muscles/atlas` 搜索（中英文/别名/部位）、SVG 三视图、信息卡、`?focus=` / `?group=` 深链接。
- 3D：Z-Anatomy（CC BY-SA 4.0）经 Blender 一次性导出 **GLB 1.53 MB / 60 块 / 约 10.6 万三角面**，
  骨骼 + 皮肤外壳（rigged v3）；Three.js 懒加载，点「看 3D」或带 `?focus/?group` 才下载；
  单块/整组高亮、皮肤/透视/肌肉模式、自动旋转、全屏、无 WebGL 回退。
- 许可与预算：`/terms` 署名；`budgets.json` 的 `atlasAssetMb: 4` 由 `check-budget.mjs` 守。

## 2. 数字总账（阶段二 → 阶段三）

| 项 | 阶段二收官 | 阶段三收官 | 说明 |
|---|---|---|---|
| 单测 | 507 / 42 文件 | **621 / 59 文件** | +114 条（探针/缓存/分批/登录/RPC/3D） |
| e2e | 84 passed / 3 skipped | **98 passed / 5 skipped** | 新增诊断页/长列表/3D/授权请求/缓存回归 |
| 首屏共享 JS | 103 kB | **101.0 kB** | 预算 115；3D 全部懒加载 |
| 最大路由 | 210.4 kB | **218.8 kB** | 预算 240；/journal/* |
| 外链脚本 | 未统计 | **0 条**（上限 2，单条 ≤3 kB） | Sentry 默认关 |
| GLB | 无 | **1.53 MB**（预算 4） | 首次不进首屏 |
| 写一次训练 | 4 次往返 | **2 次**（读 revision + RPC） | create 1 次 |
| 清空日志 | 4 次串行 | **1 次 RPC** | 缺函数自动回退 |
| 导入 1000 条 | 约 2000+ 次 | **14 次** | 每批 100 |
| 适配器契约 | 31 方法 | **36 方法** | 分页 2、聚合 2、日期 1 |
| 数据库函数 | 0 | **5 个**（save_workout/save_routine/clear_journal/exercise_records/exercise_summary） | 0002+0003 已执行 |
| 索引 | 9 条 | **10 条** | 补 workout_sets(owner_id, exercise_id) |

## 3. 九个坑（都踩过一次才写下来）

1. **纯内存遥测跨页即丢**：诊断页在 `page.goto()` 后永远是空的。改成 sessionStorage + `pagehide` 立即落盘。
2. **缓存命中率不是免费的**：TTL 时间戳用 `Date.now()` 落库，注入 `now` 的测试永远命中；改成「发起时的时间」。
3. **清缓存不取消在途请求**：必须用代数（generation）挡住旧读回填，否则「写完清缓存」会被更早的读覆盖。
4. **分页 offset 会漂**：跨设备写入导致重复行；客户端 `mergeById` 去重，不再假设页与页不重叠。
5. **导入分批不是事务**：第 3 批失败仍继续后续批次并汇总「N 条没写进去」，文案继续说实话。
6. **join 残留对象让 GLB 从 2 MB 涨到 15 MB**：`object.join()` 在当前上下文没吃掉全部源对象，导出前必须删「不在 exported 里的网格」。
7. **多用户 mesh 不能应用 Decimate**：Z-Anatomy 左右侧常是 linked duplicate，先 `obj.data.copy()` 再改。
8. **e2e 与 build 并发会写坏 `.next-e2e`**：53 条假红，单独复跑全绿；构建和 e2e 不许同时跑。
9. **create 不幂等**：同 id 重放会撞 `23505 duplicate key`（离线「服务端已写、响应丢失」理论可遇）。未修，记入 docs/17。

## 4. 欠账（诚实边界）

| 欠账 | 现状 | 何时补 |
|---|---|---|
| **M8-4 CI 压测 job** | 未做：需要仓库 secrets 与额度策略 | 用户愿意把 bench 账号放进 GitHub Secrets 时 |
| **M9 产品 P0-1～P0-6** | 组间计时器/复制上次训练/重复昨天饮食/周报/PR 墙/空状态 全部未做 | 用户圈定下一批时（M9-0 定案会） |
| **M9-12 P1 占位** | 未开工 | 同上 |
| **阶段三部署** | 线上仍是阶段二构建（没有验证码/密码/3D/诊断页） | 需要 Vercel 登录或 token，本机没有 |
| **云端一致性 e2e** | 聚合/写 RPC 只做了单测 + 手工脚本对账 | 下一次云端回归轮 |
| **S6 首轮 11.4% 4xx** | 已加 `sampleError` 但未复现出原文 | 下一次压测 |
| **create 幂等** | `23505` 未视为「已存在」 | 离线重放真出问题前 |
| **大陆直连** | `*.vercel.app` 仍被投毒解析 | 见 docs/17 #28 |

## 5. 验收表（docs/27 §9，14 条）

| # | 条目 | 结果 |
|---|---|---|
| 1 | build/lint 全绿 | ✅ |
| 2 | 单测新增 ≥60 | ✅ +114 |
| 3 | e2e 全绿 | ✅ 98 passed / 5 skipped |
| 4 | 体积预算 115/240、atlas ≤360、外链 ≤3 kB、GLB ≤4 MB | ✅（101/218.8/懒加载/0 条/1.53 MB） |
| 5 | 诊断页导出含 spans/errors/聚合、脱敏 | ✅ |
| 6 | 读 p95 ≤400 ms、写 p95 ≤800 ms | ❌ 跨洲 RTT 地板 360 ms，读 920–2339 ms；已把原因与拆分建议写进 docs/30 |
| 7 | 一次保存 ≤2 次往返 | ✅ 2 次 |
| 8 | 1000 条导入 ≤15 次 | ✅ 14 次 |
| 9 | 有会话导航 `/auth/v1/*` = 0 | ⚠️ 守门用例已写，需云端会话才真正跑过 |
| 10 | 压测报告成文 | ✅ docs/30 |
| 11 | 可交接（docs/27–31 + docs/17） | ✅ |
| 12 | 3D 单块高亮 + 映射说清 | ✅ 60/60 映射，缺的会在 nodes 里标 |
| 13 | 3D 预算 + 首次不下载 | ✅ |
| 14 | 无 WebGL / reduced-motion / 失败回退 | ✅ |

**14 条：12 通过、1 失败（#6，原因与拆分建议已写）、1 待云端复跑（#9）。**

## 6. 接手路径（只看文档就能继续）

1. 跑一遍：`npm run verify` → `npm run build` → `npm run check:budget` → `npx playwright test`。
2. 看观测：`npm run dev` → `/diagnostics`（导出 JSON 含 spans/errors）。
3. 看 3D：`/muscles/atlas`，搜索「背阔」或点「看 3D」；模型再生成见 README「三维模型怎么来」。
4. 压测：填 `.env.bench.local` → `npm run bench:seed -- --count 1000 --yes` → `npm run bench:load` → `npm run bench:clean -- --yes`。
5. 云端：`supabase/apply-phase3.sql` 已执行；自检 `supabase/verify-phase3.sql`。
6. 剩余工作从 §4 欠账表往下排。

## 7. 变更记录

- 2026-12-05：阶段三收口，本文立项；M6-6b 与索引复核并入。
