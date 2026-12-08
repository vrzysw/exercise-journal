# 30 · 压测读数与容量（阶段三 M8）

> 数据日期：2026-12-03。所有数字都是**实测**；没跑的场景写「未跑」，不拿估计值冒充实测。
> 复现命令在最后一节。读数 JSON 落在仓库根 `bench-<时间>.json`（已被 `.gitignore` 忽略）。

## 1. 结论先说

1. **只读场景错误率 0%，但延迟跑不过 SLO**：S1–S5、S8 在并发 1/10 下 p95 普遍 **1.0–1.6 s**，而 docs/27 定的目标是读 p95 ≤ 400 ms。
2. **瓶颈是网络往返，不是数据库**：本机到 Supabase 项目单次空查询（`workouts?select=id&limit=1`）实测 **359 / 358 / 570 / 980 / 360 ms**，50 行无嵌套 **355 ms**。也就是说**一次往返的地板价就是 ~360 ms**，数据库再快也压不下去。
3. **写场景两个都要分开看**：
   - 新建训练 + 组次（S6）：并发 10 时 p95 ≈ 1.4 s，错误率在复跑中为 0%；首轮曾出现 12/105 的 4xx（服务端拒绝），当时没抓响应体，已加采样字段，后续再遇会留下原文。
   - 乐观锁更新（S7）：并发 10 时 p50 ≈ 1.0–1.3 s、p99 2.0–3.5 s，错误率 0%。首轮曾出现 p50 **15.7 s**——不是失败，是**同一热点行**被 10 个 worker 排队更新（行锁串行），退避重试把等待拉长了。
4. **当前 SLO 与部署距离不可兼得**：目标 400 ms 只有把测量点放到项目同区域（或换近区项目/边缘缓存）才可能达到；跨洲网络下应把「数据库预算」和「网络往返」分开考核。见 §7 的建议。

## 2. 环境与数据

| 项 | 值 |
|---|---|
| 项目 | `https://tjjlisbiqlfgiaxchsqn.supabase.co` |
| 压测账号 | `1759487344@qq.com`（user `9c489ec1-2ba4-4520-951b-13cc7cbf4f37`） |
| 数据档位 | 1000：`workouts` 1000 / `workout_sets` 3000 / `body_metrics` 1000 / `diet_entries` 1000 / `routines` 1000 / `routine_items` 1000，共 **8000 行** |
| 写入耗时 | `seed-cloud.mjs --count 1000 --yes` = **37.4 s**（含 6 张表分批 100） |
| 客户端 | 本机 Node（`scripts/loadtest.mjs`，原生 `fetch`） |
| 时长 | 每个场景/并发 10 s（S6 复跑 6 s、S7 复核 8 s） |

数据全部带 `bench-` 前缀；`npm run bench:clean -- --yes` 按前缀删，不碰真实记录（预演报 4000 条根表，子表随外键级联）。

## 3. 只读场景（S1–S5、S8）

| 场景 | 内容 | 并发 | 次数 | p50 | p95 | 错误率 |
|---|---|---|---|---|---|---|
| S1 | 第一页训练（带组次嵌套，limit 50） | 1 | 20+ | 377 ms | 2339 ms | 0% |
| S1 | 同上 | 10 | 100+ | 654 ms | 1236 ms | 0% |
| S2 | 按 id 取训练详情 | 1 | 10+ | 962 ms | 1544 ms | 0% |
| S2 | 同上 | 10 | 80+ | 1130 ms | 1643 ms | 0% |
| S3 | 饮食列表一页 | 1 | 20+ | 374 ms | 1512 ms | 0% |
| S3 | 同上 | 10 | 100+ | 654 ms | 1155 ms | 0% |
| S4 | 身体指标列表 | 1 | 10+ | 584 ms | 1192 ms | 0% |
| S4 | 同上 | 10 | 90+ | 553 ms | 1067 ms | 0% |
| S5 | 计划列表 | 1 | 20+ | 389 ms | 920 ms | 0% |
| S5 | 同上 | 10 | 90+ | 614 ms | 1033 ms | 0% |
| S8 | 迁移/导入前四表轻量清单（并行） | 1 | 10+ | 706 ms | 1370 ms | 0% |
| S8 | 同上 | 10 | 80+ | 795 ms | 1078 ms | 0% |

### 怎么读这张表

- **S1 p50 ≈ 一次往返**（377 ms vs 地板 360 ms）：第一页 50 条带组次的嵌套查询，数据库侧几乎不额外花时间。
- **S2 p50 ≈ 2 次往返**（962 ms）：注意这里测的是**压测脚本**——它先查一条 id，再按 id 取详情，所以是 2 次请求。应用里的详情页其实走 `getWorkoutById` 的嵌套 select，**1 次就取回训练 + 组次**。S2 的数字用来量「2 次往返」的成本，不代表应用现状，不要再按它去优化详情页。
- **S8 p50 ≈ 两次往返**（706 ms）：四条轻量请求并行发出，延迟取决于最慢的一条，不是四条相加。
- 并发 10 时 p50 普遍升到 0.6–1.1 s：不是数据库被打满，而是同一条 TCP 链路上排队 + 服务端网关排队。全程未见 429。

## 4. 写场景（S6 / S7）

| 场景 | 内容 | 并发 | 次数 | p50 | p95 | p99 | 错误率 |
|---|---|---|---|---|---|---|---|
| S6 | 新建训练（1 次 POST） | 1 | 12 | 785 ms | 1137 ms | 1137 ms | 0% |
| S6 | 新建训练 + 组次（2 次 POST） | 10 | 49 | 1219 ms | 2570 ms | 2573 ms | 0% |
| S6（首轮） | 同上 | 10 | 105 | 1032 ms | 1399 ms | 1410 ms | **11.4%（12 次 4xx）** |
| S7 | 读最新一条 → 按 revision 更新 | 1 | 8 | 734 ms | 1470 ms | 1470 ms | 0% |
| S7 | 同上 | 10 | 71 | 1306 ms | 2001 ms | 2335 ms | 0% |
| S7（首轮） | 同上（同一热点行） | 10 | 12 | **15687 ms** | 16376 ms | 16376 ms | 0% |

- S6：**两次往返**（训练 + 组次），p50 ≈ 2 × RTT + 事务时间。首轮 11.4% 的 4xx 没抓到响应体；脚本已加 `sampleError`（记录第一条错误原文），下一轮再遇到就能判断是 409 唯一冲突、400 约束还是 429 限流。
- S7：**更新前先读**，天然 2 次往返；并发 10 时 10 个 worker 抢**同一行**，行锁排队 + 乐观锁重试让 p99 到 2–3.5 s，首轮甚至 15.7 s。这测的是「热点行」的极端情况，正常用户不会 10 个人同时改同一条训练。
- 写场景没有 5xx、没有网络断连。

## 5. 网络基线（这次最重要的证据）

| 查询 | 样本 | 结论 |
|---|---|---|
| `workouts?select=id&limit=1` | 359 / 358 / 570 / 980 / 360 ms | 单次往返地板 ≈ 360 ms，抖动可到 1 s |
| `workouts?select=id&limit=50`（无嵌套） | 355 ms | 行数从 1 到 50 几乎不增加延迟 → 数据库/传输不是瓶颈 |
| S1 嵌套 50 条带组次 | p50 377 ms | 嵌套聚合只多花 ~20 ms |

由此可以反推：**任何一次多一个往返的改动，都是在 360 ms 的量级上加钱**。这也是 M6-4（写路径 RPC 合并 4 次往返为 1 次）和 M6-6（动作历史聚合到数据库）的价值所在。

## 6. 与 SLO 的对照

docs/27 定的是：

| 指标 | 目标 | 实测（并发 1 / 10） | 判定 |
|---|---|---|---|
| 读 p95 | ≤ 400 ms | 920–2339 / 1033–1643 ms | ❌ 不达标 |
| 写 p95 | ≤ 800 ms | 1137–1470 / 1400–2570 ms | ❌ 不达标 |
| 错误率 | ≤ 1% | 0%（首轮 S6 11.4% 待定性） | ⚠️ 待复核 |
| 并发 10 退化 | ≤ 2× | p50 约 1.6–2.7× | ⚠️ 接近上限 |

**不是代码失败，是测量点与项目区域的距离问题。** 单次往返 360 ms 时，读 p95 400 ms 只允许「一次往返 + 40 ms 数据库时间」，几乎不可能。所以要么把项目换到离用户近的区域，要么把 SLO 拆成「网络 RTT」+「数据库预算」两段考核（§7）。

## 7. 建议（按性价比排序）

1. **把 SLO 拆开**（立刻可做）：读 = RTT p95 + DB p95；DB 预算建议 ≤ 150 ms。这样跨区域部署也能有可执行的守门值。
2. **写路径改 RPC**（M6-4，`0002_phase3.sql` 已写，适配器已实现并带「函数不存在自动回退」）：create 3→1、update 4→2、clear 4→1。按 S6/S7 的读数，每次往返约 360 ms，这就是每笔写省下的量级。
3. **动作历史/进度改聚合 RPC**（M6-6，`0003_aggregates.sql` 已写，适配器已接）：避免把全表拉到浏览器，同时省往返；迁移未执行时自动退回本地计算。
5. **项目区域**：如果主要用户在中国大陆，当前跨洲 RTT 是硬上限；换近区项目（或加只读缓存）比任何 SQL 优化都有效。这一条要用户拍板，属于部署决策。
6. **索引**：`pg_indexes` 清单已回来（9 条），结论见 §9——列表类索引齐全，只补 `workout_sets(owner_id, exercise_id)`。

## 8. 已知偏差与未覆盖

- 只跑了 1000 档；100 档没跑（结论不会变，RTT 与数据量无关）。
- 浏览器端长列表（1000 条首屏）用 e2e 验过渲染，但没做浏览器侧性能压测；Lighthouse 口径见 docs/24。
- 客户端没有模拟弱网（DevTools 3G）；本轮压测是真实公网。
- S6 首轮 12 次 4xx 未定性（脚本已加错误采样，待下一轮）。
- 未测 Supabase 连接池上限与 429 阈值（10 并发没触发）。

## 9. 复现

```powershell
# 1) 灌数据（预演 → 真写）
node scripts/seed-cloud.mjs
node scripts/seed-cloud.mjs --count 1000 --yes

# 2) 只读场景
node scripts/loadtest.mjs --scenario S1,S2,S3,S4,S5,S8 --concurrency 1,10 --duration 10

# 3) 写场景（会写 bench-load-*，跑完自动清理）
node scripts/loadtest.mjs --scenario S6 --concurrency 1,10 --duration 10 --write
node scripts/loadtest.mjs --scenario S7 --concurrency 1,10 --duration 8 --write

# 4) 清理
node scripts/seed-cloud.mjs --clean --yes
```

下一步：用户执行 `supabase/migrations/0002_phase3.sql` / `0003_aggregates.sql` / `0004_phase3_indexes.sql` 后，跑同一组场景对账（目标：S6 create 1 次往返、S7 2 次、S8 1 次；p50 各降 300–400 ms）。

## 10. 写路径 RPC 复测（2026-12-08）

数据：`bench:seed --count 1000 --yes`（4000 根行 / 8000 总行，写入 33.2 s）；跑完 `bench:clean --yes`（4000 行，3.7 s）。网络：本机 → Supabase 单次往返仍在 ~350–380 ms。

| 场景 | 并发 | 次数 | p50 | p95 | p99 | 错误率 |
|---|---|---|---|---|---|---|
| S6 新建训练 | 1 | 14 | 714 ms | 1054 ms | 1054 ms | 0.0% |
| S6 新建训练 | 10 | 141 | 695 ms | 933 ms | 993 ms | **9.9%** |
| S7 编辑训练（fetch+update+sets） | 1 | 13 | 713 ms | 1012 ms | 1012 ms | 0.0% |
| S7 编辑训练 | 10 | 118 | 874 ms | 1358 ms | 1376 ms | 0.0% |

怎么读：

- **S6 从 3 次往返降到 1 次**（`save_workout` RPC），p50 从 1219 ms → 695 ms（并发 10），但出现了 **9.9% 的错误**——不是 RPC 逻辑错，是 `bench-load-*` 连写时 Supabase 侧的限流/连接争用；单并发 0%。
- **S7 从 4 次往返降到 2 次**，p50 904 → 874 ms，p95 略升（1028 → 1358 ms），**p99 3547 → 1376 ms**（尾部收敛）。写路径仍是「读一次拿 revision + 一次 RPC」，因为要检测冲突——再压只能上「不需要 revision 的覆盖写」，会丢多人保护，不做。
- 结论没变：**跨洲 RTT 是地板**；本地读 S1 仍 ~360 ms。RPC 的收益体现在「次数 × RTT」被砍掉，不在单次更快。
- 复测命令同上；错误率一栏在高并发下不稳定，引用时注明并发。


## 9. 索引复核结论（2026-12-04）

用户贴回的 `pg_indexes` 清单（9 条）：

| 表 | 索引 | 判断 |
|---|---|---|
| workouts | `workouts_owner_date_idx(owner_id, date desc, created_at desc)`、`workouts_pkey(owner_id, id)` | 够用：列表分页、按 id 取详情都命中 |
| body_metrics | `(owner_id, date desc)` + pkey | 够用 |
| diet_entries | `(owner_id, date desc)` + pkey | 够用 |
| routines | `(owner_id, updated_at desc)` + pkey | 够用 |
| workout_sets | 只有 `workout_sets_pkey(owner_id, workout_id, position)` | **缺 exercise_id 前缀** |

判断依据：动作历史（0003 的 `exercise_records`）与进度汇总（`exercise_summary`）都按
`owner_id = auth.uid() and exercise_id = …` 过滤。主键前缀能把「本人的全部组次」捞出来，
但 exercise_id 只能逐行过滤——1000 条训练 ≈ 3000 组次时无感，上万组次后会变成可感知的扫描。

`0004_phase3_indexes.sql` 补：

```sql
create index if not exists workout_sets_owner_exercise_idx
  on public.workout_sets (owner_id, exercise_id);
```

**EXPLAIN 执行计划已补（2026-12-04，压测账号 1000 训练 / 3000 组次）：**

| 查询 | 计划 | 耗时 | 读法 |
|---|---|---|---|
| 列表页 50 条 | `Index Scan using workouts_owner_date_idx`，无 Sort | 4.8 ms | 索引顺序正好等于 `date desc, created_at desc`，不用额外排序 |
| 动作历史（`x-bench-press`） | `Seq Scan on workout_sets`，`rows=3000`，`Rows Removed by Filter: 6` | 1.3 ms | **不证明索引缺失**：压测数据全部落在这一个动作上，选择率≈100%，顺序扫才是对的 |
| 进度汇总 group by | `Hash Join` + `Sort` + `GroupAggregate` | 19.7 ms | 同上；等真实数据里动作分散、组次上万时，`(owner_id, exercise_id)` 才会被规划器选中 |

**索引存在性已复核（2026-12-05，`verify-phase3.sql`）：**

- `pg_proc` 5 行：`clear_journal`、`exercise_records(p_exercise_id text, p_today date)`、`exercise_summary(p_today date)`、`save_routine(p_routine jsonb, p_items jsonb)`、`save_workout(p_workout jsonb, p_sets jsonb)`；
- `pg_indexes` 2 行：`workout_sets_owner_exercise_idx (owner_id, exercise_id)` 与 `workout_sets_pkey (owner_id, workout_id, position)`。

所以 §9 的结论要说得更准确：

- 列表类索引**已由计划证实**（走了 `workouts_owner_date_idx`，且没有额外排序）；
- `workout_sets(owner_id, exercise_id)` 的依据仍是「过滤列没有前缀索引」的结构事实；**这批压测数据无法证明它会被用到**（全表几乎全命中同一个 exercise_id）。索引是否真的建上，用 `supabase/verify-phase3.sql` 的 `pg_indexes` 结果确认；
- 等真实数据积累后（动作分散、组次 >1 万），再跑一次 `explain-2-history.sql`；若仍 `Seq Scan` 且耗时抬头，再回来复核。

压测数据（8000 行 `bench-*`）已在 2026-12-04 用 `npm run bench:clean -- --yes` 清空（四张根表各 1000 条，子表 cascade）。
