# 后端：表结构、RLS 与迁移（M3-2）

> 一句话：**日志从"这台浏览器"搬到"这个账号"，但别人的账号读不到你的行**。
> 本文只写「库长什么样、怎么建、怎么验」；接线（supabase-js、登录）留给 M3-3。

## 1. 为什么先建库，后接线

M3-1 已经把日志仓储拆成了适配器（`JournalAdapter`，见 [13-journal-adapter.md](./13-journal-adapter.md)）。
M3-2 要回答的是另一个问题：**这份数据在云端应该长什么样**。

先定表结构的好处是：接线时适配器只需要做「camelCase ↔ snake_case + 拆子表」的映射，
不需要一边接 API 一边还改表。表结构一旦上线，改起来要迁移、要兼容旧行，代价比现在高得多。

## 2. 七张表

迁移脚本：`supabase/migrations/0001_init.sql`（可重复执行）。

| 表 | 对应实体 | 主键 | 说明 |
|---|---|---|---|
| `profiles` | 账号资料 | `id` = `auth.users.id` | 由触发器在注册时自动建一行 |
| `workouts` | `WorkoutLog` | `(owner_id, id)` | 组次拆到 `workout_sets` |
| `workout_sets` | `WorkoutLog.sets[]` | `(owner_id, workout_id, position)` | 顺序靠 `position` 保 |
| `body_metrics` | `BodyMetric` | `(owner_id, id)` | 一个日期一条快照 |
| `diet_entries` | `DietLogEntry` | `(owner_id, id)` | 只存 `food_id` + 克数 |

### 2.1 硬约束：迁移与导入**必须原样保留 id**

`(owner_id, id)` 用本机生成的文本 id 当主键，这个决定的收益不只是「幂等重放」——它还让
「本机那份」和「云端那份」可以被逐条对上号（`diffStores` 就是拿 id 认同一条，见 [07-journal.md](./07-journal.md) §8.14）。

所以有一件事绝对不能做：**迁移/导入时重新生成 id**。id 一改，两边立刻全成了「新的」，
界面上的「两边重复 N 条」会永远显示 0，闸也就白设了。如果将来真要换 id 方案（比如改用 uuid v7 重生成），
必须同时给出「旧 id → 新 id」的映射，否则等于把所有历史记录变成两份互不相认的数据。
| `routines` | `Routine` | `(owner_id, id)` | 动作行拆到 `routine_items` |
| `routine_items` | `Routine.items[]` | `(owner_id, routine_id, position)` | 只存目标组次，不存重量 |

### 三个刻意的决定

1. **`id` 用 `text`，不用 `uuid`**
   本地 id 是 `w-时间戳-随机` 这种字符串，撤销、冲突检测、导出/导入都按它对齐。
   换成 uuid 会让「导出 → 导入」在 id 上对不上，`restoreWorkout()` 的 conflict 判定直接失效。

2. **主键是 `(owner_id, id)` 而不是 `id`**
   同一个 id 在两个账号下互不干扰；将来「分享一份计划给朋友」也不会撞主键。

3. **子表用 `position` 而不是 `sort_order` 或时间戳排序**
   `position` 是数组下标，导入时能原样还原；用时间戳会因为同毫秒插入而乱序。

## 3. RLS 矩阵

每张表都 `enable row level security`，策略一律 `owner_id = auth.uid()`（`profiles` 用 `id`）。

| 表 | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `profiles` | `id = auth.uid()` | `id = auth.uid()` | `id = auth.uid()` + `with check` | `id = auth.uid()` |
| `workouts` | `owner_id = auth.uid()` | 同左 `with check` | `using` + `with check` | `using` |
| `workout_sets` | 同上 | 同上 | 同上 | 同上 |
| `body_metrics` | 同上 | 同上 | 同上 | 同上 |
| `diet_entries` | 同上 | 同上 | 同上 | 同上 |
| `routines` | 同上 | 同上 | 同上 | 同上 |
| `routine_items` | 同上 | 同上 | 同上 | 同上 |

**为什么 `update` 一定要写 `with check`**：只写 `using` 时，用户可以把自己行的 `owner_id`
改成别人——`using` 只校验"能不能改这一行"，`with check` 才校验"改成什么样"。少了它是**越权漏洞**。

**anon 一律 revoke**：日志是私有数据，未登录连表都不该摸到。
建项目时关掉了「Automatically expose new tables」，所以还必须**显式** `grant ... to authenticated`，
否则登录用户会得到 `permission denied for table workouts`（这个坑很容易被当成 RLS 配错）。

## 4. 怎么跑

1. Supabase Dashboard → **SQL Editor** → New query；
2. 整份粘贴 `supabase/migrations/0001_init.sql` → **Run**；
3. 期望输出 `Success. No rows returned`；
4. 验证：左侧 **Table Editor** 里能看到 7 张表；**Authentication → Policies** 里每张表 4 条策略。

脚本是幂等的（`create table if not exists`、`drop policy if exists` 再建），跑第二遍不会报错。

## 5. 双账号验收（不需要写代码就能验）

前提：Authentication → Users 里有两个测试账号，记下两个 uuid（称为 A、B）。

在 SQL Editor 里依次执行下面两段。`set local role authenticated` + `set local request.jwt.claims`
是把当前会话**伪装成某个登录用户**，这样 `auth.uid()` 才有值——不加这两行，`auth.uid()` 是 null，
你会看到「0 行」，误以为策略生效了，其实只是没登录。

```sql
-- ① 用 A 的身份插一条，再确认它只属于 A
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA","role":"authenticated"}';

insert into public.workouts (owner_id, id, date, session_name, created_at, updated_at)
values (auth.uid(), 'w-rls-a', current_date, 'RLS 自检 A', now(), now());

select count(*) as a_sees from public.workouts;          -- 应为 1
commit;
```

```sql
-- ② 换成 B 的身份：B 一行都看不到，也插不进 A 的 owner_id
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"BBBBBBBB-BBBB-BBBB-BBBB-BBBBBBBBBBBB","role":"authenticated"}';

select count(*) as b_sees from public.workouts;            -- 应为 0

insert into public.workouts (owner_id, id, date, session_name, created_at, updated_at)
values ('AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA', 'w-rls-hack', current_date, '越权', now(), now());
-- 期望：ERROR: new row violates row-level security policy for table "workouts"
commit;
```

```sql
-- ③ 收尾：用 service_role（SQL Editor 默认就是超级权限）删掉自检数据
delete from public.workouts where id in ('w-rls-a', 'w-rls-hack');
```

判定标准：

| 检查 | 期望 |
|---|---|
| ① `a_sees` | `1` |
| ② `b_sees` | `0` |
| ② 越权 insert | 报 `violates row-level security policy` |
| 匿名访问 | `select` 直接 `permission denied`（没有 grant） |

## 6. 密钥纪律

| 变量 | 用在哪 | 能不能进前端 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 客户端 | 可以（只是域名） |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 客户端 | 可以（它只代表"匿名身份"，能力受 RLS 限制） |
| `SUPABASE_SERVICE_ROLE_KEY` | **只准在脚本/服务端** | **绝对不能**：它绕过 RLS，等于数据库管理员 |

- `.env.local` 已在 `.gitignore`（`.env*.local`）里；`.env.example` 只有三个空变量名，可以提交；
- 本项目的代码**目前一处都没读** `SERVICE_ROLE_KEY`——M3-3 也只会用它做本地迁移脚本，
  不放进 `src/`（放进 `src/` 有被打包进客户端的风险）。

### 6.1 事故记录：secret key 曾出现在聊天记录里（2026-11-27）

- **发生了什么**：建项目后，`sb_secret_…`（等同于数据库管理员，绕过全部 RLS）被整串贴进了对话。
- **处置**：① 这个仓库**任何文件都不写它**（`.env.local` 里 `SUPABASE_SERVICE_ROLE_KEY=` 故意留空，
  源码与测试里没有任何引用）；② 要求在新版 Dashboard 的 **Project Settings → API Keys → Secret keys**
  里撤销并重建，撤销后旧串立刻失效；③ 项目不需要 secret key，撤销不影响任何功能。
- **教训**：贴配置时只贴 `NEXT_PUBLIC_*` 两项（URL + publishable key）；凡是名字里带
  `secret` / `service_role` 的，**连截图都不要**。

### 6.2 真库探针（如何只用 publishable key 验证连通）

```bash
# ✅ 通：GoTrue 健康检查，200 且返回版本号
curl -s -w '\nHTTP %{http_code}\n' -H "apikey: <publishable>" \
  https://<ref>.supabase.co/auth/v1/health

# ✅ 通且权限被正确挡住：匿名身份查日志表 → 42501 permission denied（说明 anon 已被 revoke）
curl -s -w '\nHTTP %{http_code}\n' -H "apikey: <publishable>" \
  "https://<ref>.supabase.co/rest/v1/workouts?select=id&limit=1"

# ⚠️ 会 401 "Secret API key required"：这是新版 key 体系的正常现象，
#    /rest/v1/ 根路径（OpenAPI 列表）只认 secret key，不代表发布 key 无效。
```


## 7. 适配器：从骨架到接线（M3-3）

`src/data/adapters/remote-journal-adapter.ts` 里的 `createRemoteJournalAdapter(client)`
已经实现全部 29 个方法，**每个方法都有单测**（假 client，不联网）。

三条约定：

1. **snake_case 只活在这一层**：`session_name` ↔ `sessionName`，页面与领域类型永远看不到下划线；
2. **乐观锁用 `revision`**：`update ... .eq("id", id).eq("revision", 旧值).select("id")`，影响 0 行 → 返回 `null`
   （"记录不在了，或被别的设备改过"），由界面提示重读——不是覆盖，也不是假装成功；
3. **没登录就抛人话**（`NOT_SIGNED_IN_MESSAGE`），不返回空数组：空数组会被读成"云端的记录都没了"。

写路径的两个细节：

- `workouts` 与 `workout_sets` 是「先删后插」而不是逐条 diff——组次是整体，删中间一组后编号会顺延；
- `importJournalText` 是「先清空再写」，中途失败会抛「导入中断：已清空云端，但有 N 条没写进去…
  用同一份文件重试不会重复」——**不假装原子**，因为 PostgREST 一次只能发一条语句。

开关只有两个函数（`src/data/adapters/index.ts`）：

```ts
useRemoteJournal(client);  // 登录成功后
useLocalJournal();         // 退出登录 / 想用本机模式
isRemoteJournal();         // 界面据此提示「数据在云端」还是「只在这台浏览器」
```

`ensureSeeded()` 在云端是**空实现**：不往用户账号里塞演示数据（本地的 9 条示例记录只属于本机模式）。

## 8. M3-4 进度

已完成（本轮）：

1. **登录开关挂到界面**：`src/features/account/journal-mode-store.ts`（模块级 store + `useSyncExternalStore`）
   在页头账号位挂载时调一次 `initJournalMode()` —— 有会话就 `useRemoteJournal(client)`，没有就 `useLocalJournal()`；
2. **账号位**：本机模式显示「登录（可选）」，云端模式显示邮箱 + 退出（`AccountMenu`，桌面在导航右侧、移动端在「免责」左边）；
3. 适配器里的 `this` 自引用全部改成闭包函数 / 具名 `adapter`（解构调用不再丢 `this`）；
4. 单测 `tests/unit/journal-mode.test.ts` 3 条（文案：云端带邮箱、拿不到邮箱不说 null、本机不冒充云端）。

还没做：e2e 假会话（`storageState` 或拦截 `/auth/v1/**`）——它需要一份真会话 cookie 的形状，
在 SMTP 配好、能真登录一次之前，这一条的证明力只能靠单测。

### 8.1 M3-4b 离线写穿队列

| 文件 | 职责 |
|---|---|
| `src/data/sync/outbox.ts` | 纯逻辑：15 种操作、合并规则、指数退避（上限 60s）、LWW |
| `src/data/sync/outbox-runner.ts` | 落盘 `exercise.outbox.v1` + 按 kind 分派到适配器（create/restore 都走 `restore*`，靠 upsert 保住本地 id） |
| `src/data/sync/outbox-limits.ts` | 队列 200 条上限、单条 32KB，超限抛 `OutboxRejectedError` |
| `src/data/sync/queued-adapter.ts` | `withOfflineQueue(adapter)`：断网时新增/删除/撤销入队 + 乐观返回；**修改直接拒绝** |
| `src/data/sync/sync-engine.ts` | 启动 / `online` / 30 秒兜底三个触发点 + 状态 store |
| `src/features/account/OutboxBadge.tsx` | 页头「待同步 n 条」（队列空则不渲染） |
| `src/features/journal/OutboxPanel.tsx` | `/journal/data` 的「立即重试」+ 上次失败原因 |

角标的条数**不读引擎状态**：`sync-engine.startSync()` 只在云端模式启动，
而队列是「设备本地的事实」——登录时入队、退出登录后队列还在，界面却会归零。
所以条数走 `subscribeOutboxCount`（直接订阅 `exercise.outbox.v1` 与 `outbox:changed`），
引擎状态只决定要不要显示「同步中…」。守门测试：`tests/unit/outbox-badge.test.ts`。

两个反直觉的决定，写下来免得以后改回去：

1. **修改不同步**：`updateWorkout/updateBodyMetric/updateRoutine` 断网时直接抛 `OFFLINE_EDIT_MESSAGE`。
   修改要带 `revision` 做乐观锁，离线时手里的 `revision` 是旧的，排队重放等于拿过期的版本去覆盖云端的新版本。
   假装成功比失败更糟。
2. **服务端拒绝不重试**：`isNetworkError` 只认 `Failed to fetch` / `fetch failed` / `AbortError` / `status: 0`。
   `403 permission denied` 这类错误重放一百次也一样，必须原样抛出去让人看见。

读数：`npm run verify` exit 0（291 单测 / 27 文件）、`lint` 干净、`build` 103 kB 不变、`playwright` 31 passed。
**未做**：断网 e2e（拦截 `/rest/v1/**`）——需要真会话，不伪造。

#### 8.1.1 断网时「认不出网络错误」的两次事故（M4-3b / M4-4b）

这两条都是**真实演练**抓到的，不是推演：

| 时间 | 症状 | 根因 | 修法 |
|---|---|---|---|
| 2026-11-29 M4-3b | 登录后断网保存，提示「还没登录」 | `ownerId()` 用 `auth.getUser()`（发网络请求），断网必失败 → 抛的不是网络错 | 改 **session 优先**：先 `auth.getSession()`（纯本地读 cookie） |
| 2026-11-29 M4-4b | 提示「保存训练记录失败（**\[object Object\]**）」，且队列没进、本机也没落 | ① `fail()` 里 `String(cause)` 对 PostgREST 的空壳 `{message:"",details:"",hint:"",code:""}` 只得到 `[object Object]`；② 包装成普通 `Error` 后，`isNetworkError` 只认 message 关键词 → 认不出，于是既不入队也不落盘 | ① `describeError()` 兜底链（message→details→name→code→HTTP→JSON），永不返回 `[object Object]`；② `isTransportFailure()` 增加一条判据：**有 `code` 字段但为空且无 HTTP status ⇒ 传输失败**（真实业务错误一定带 code，如 `42501`）；命中时抛 `TransportFailure`，队列直接认得 |

顺带修的第三处：远程适配器的四个 `delete*` 原本 `return !error`（断网时返回 `false`），队列分不清「删失败」和「网络断」——改成 `if (error) await fail(...)` 后抛，让队列能接手。

守门测试：`tests/unit/transport-error.test.ts`（19 条，含「空壳算网络错误 / 有 code 不算」）、
`tests/unit/remote-adapter.test.ts` 的「断网错误的形状（M4-4b）」4 条（含「删除也要抛」）。
红验证：把 `describeError` 退回 `String(cause)` + 把空 code 判据改坏 → 5 failed；还原后全绿。

**教训**：错误对象**不能直接当字符串用**。任何「把 cause 拼进人话」的地方，都必须先归一化；
更重要的是，分类（该不该入队）必须看**原始形状**，不能看包装过的那句话。

### 8.1 「把本机记录搬到云端」卡片（M3-4b）

`/journal/data` 顶部，只在**云端模式**且本机还有真实记录时出现；一键「带到云端」。

四条规则写死在代码里：

1. **不搬 `demo-` 前缀**——演示数据是给所有人看的样板，搬到某个人的云账号里就变成"他自己的假记录"；
   `withoutDemoRecords()` 做这件事（纯函数，单测锁住）；
2. **搬的是复制**：本机那份原样保留当备份（云端清过一次，浏览器里那份就是最后一份）；
3. **一步确认**，不做两步：这不是覆盖性操作，最坏结果是云端多一份同样的记录；
4. 数字只有一个：「N 条」，底下小字拆开训练/饮食/体重/计划（`countRecords` + `totalRecords`）。

单测：`tests/unit/journal-migrate.test.ts` 4 条（剔 demo、四类都算、空库 0 条、纯函数不改原对象）。


> **反直觉的一条经验**：第一次实现是把 `<JournalModeProvider>` 套在根布局上，结果 e2e 里
> 同一个 `data-*` 钩子同时匹配到新旧两棵树（`strict mode violation: resolved to 2 elements`），
> 4 条 e2e 红。改成「模块级 store + `useSyncExternalStore`、不做任何包裹」后 31 条全绿。
> 根因：在根布局外包一层客户端组件 = 把整棵树塞进客户端边界，客户端导航时旧树残留。


## 8.5 时长 0 让离线队列永久卡住（2026-11-30）

线上真实事故，两处根因、都不在"网络"上：

| 症状 | 根因 | 修法 |
|---|---|---|
| 断网记一笔、联网后数据页一直显示「待同步 1 条」、页头是「同步中…」不灭，数据页写着 **「上一次没成功：云端拒绝了这条训练记录」** | 界面允许「时长不填」（= 0），而 `workouts` 表上有 `duration_min between 1 and 600`，重放时 insert 被约束直接拒掉；队列按设计**永不出队**（只有网络错误才该退避重试，业务拒绝该暴露给人看） | `src/data/repositories/journal.local.ts` 的 `normalizeDuration()` 与 `remote-journal-adapter.ts` 的 `durationOrNull()`：`<= 0` 一律写 `null`（= 不知道时长），本地与云端口径一致 |
| 队列只报「云端拒绝了这条训练记录」，查不出是哪条约束 | `upsertWorkout` 把 PostgREST 错误 `return "failed"` 吞掉了，`dispatch()` 只能硬编一句话 | 改成 `await fail("保存训练记录失败", error)`：断网 → `TransportFailure`（可重试）；业务拒绝 → 带 PostgREST 原文抛出，显示在「上一次没成功」那行 |

守门测试：`tests/unit/journal-edit.test.ts`（0 → null、45.6 → 46）、`tests/unit/remote-adapter.test.ts`（upsert 后 `duration_min` 是 `null`；约束错误必须 `rejects.toThrow(/workouts_duration_range/)`，不许吞成 `"failed"`）。

教训一句话：**「不填」和「填 0」在界面上是同一件事，在数据库里是两件事**——收口要在数据层，别指望用户永远不填 0。

## 9. 验收读数

### 9.1 M3-2（表结构与 RLS）

| 项目 | 结果 |
|---|---|
| `supabase/migrations/0001_init.sql` | 7 张表 + 28 条策略 + 7 条 grant + 4 个 `updated_at` 触发器 |
| `tests/unit/backend-schema.test.ts` | 静态读 SQL：每张表都开 RLS、每张表 4 条策略且都含 `auth.uid()`、没有给 anon 授权、子表有 `on delete cascade` |
| 迁移执行 | 用户在自己的 Supabase 项目里跑通：`Success. No rows returned` |
| 结构核对（真库） | `rls_enabled` 7 张表全 `true`；`policy_count` 7 张表全 `4` |
| 账号 A 自检 | `i_am` = A 的 uuid；`a_sees` = 1（A 看到自己那条）；`a_own` = 1 |
| 越权插入（A 的会话写 B 的 owner_id） | `42501 new row violates row-level security policy for table "workouts"` ✅ 被拦 |
| 匿名身份（不带 JWT） | `42501 permission denied for table workouts` ✅ 被 revoke 挡住（HINT 建议 grant 给 anon，**不能照做**） |
| 收尾清理 | `after_cleanup` = 0 ✅ |
| REST 探针（只用 publishable key） | `/auth/v1/health` → `200`（GoTrue v2.199.0）；`/rest/v1/workouts?select=id&limit=1` → `401 … 42501 permission denied`；`/rest/v1/` 根路径 → `401 Secret API key required`（新版体系正常） |
| 双账号隔离（`supabase/selfcheck/rls-two-user.sql` 六段） | B 查 A 的记录 `b_sees` = **0**；B 试改 **0 行**；B 试删 **0 行**；回到 A 那条仍在（`a_still_there` = **1**、名字未被改成「B 想改」）；收尾删除成功、无残留 ✅ |
| 结论 | RLS 真库验证**完整**（结构 7×4 + 越权拦 + 匿名拦 + 双账号隔离 + 清理） |

> 说明：用户截图里那条越权 insert 的报错，在「claims 没生效、`auth.uid()` 为 NULL」时也会出现，
> 所以它**不能**替代 `b_sees = 0`；两者都要有才算 RLS 验证完整。
> 双账号那六段是用户按脚本跑完后口头确认「读数与预期一致」（本轮未留截图，脚本已在仓库里可复跑）。

### 9.2 M3-3（适配器接线）

| 项目 | 结果 |
|---|---|
| `tests/unit/remote-adapter.test.ts` | **10 条**：29 键与本地实现一致；`session_name`→`sessionName` 且 sets 按 `position` 排序；权重 `"60.00"`→`60`、`rpe` 空→`null`；未登录抛人话；新建时组次带 `position` 且每行有 `owner_id`；更新带 `revision` 条件、0 行→`null`；撤销 `conflict`/`restored` 两态；导入先删四表再写回；坏文件一字节不写；`useRemoteJournal`/`useLocalJournal`/`isRemoteJournal` 切换生效 |
| `npm run verify` | exit 0，**258 单测 / 23 文件**（M3-2 时 244 → 251 → 258） |
| `npm run build` | exit 0，`First Load JS shared by all 103 kB`（适配器是纯 TS，零客户端增量） |
| 真库联调 | **尚未做**：需要邮箱 SMTP 配好、能真登录取到会话；M3-4 第一件事就是它 |


## 10. 云端 e2e 的登录态自检（2026-12-01）

`tests/e2e/cloud.spec.ts` 要真会话才能跑，而 `tests/e2e/.auth/state.json` 是**某一次登录**的快照：access token 1 小时就过期。过期之后的表现很难看——用例红，但红的是「怎么读不到云端数据」，看着像功能坏了。

`npm run test:e2e:cloud` 现在先跑 `scripts/check-auth-state.mts`（`node --experimental-strip-types` 直接执行 TS）：

| 情形 | 输出 | 退出码 |
|---|---|---|
| 没设 `CLOUD_E2E_BASE` | 「云端用例会被跳过，不用自检」 | 0 |
| 没有 `state.json` | 「要真跑一次：npm run auth:state」 | 0 |
| 有会话、refresh 成功 | 「✓ 会话可用（已换到新 token，可用 N 分钟）」 | 0 |
| 有会话、refresh 被拒 | 「✗ 会话已失效（HTTP 400）」+ `error_code` + 修法 | **1** |
| 连不上 Supabase | 「⚠️ 自检跳过（先看网络/代理）」 | 0 |

设计取舍：

- **判据是「能不能换到新 token」，不是「expires_at 有没有过」**。2026-12-01 实测：快照里 access token 已过期 46 分钟，但 refresh token 还能用，supabase-js 自己会续——按过期时间判会把人骗去重新登录。
- **网络不通不拦**（exit 0）。沙箱/地铁里连不上 Supabase 不等于登录态坏了，硬拦只会让人白折腾。
- 解析逻辑放在 `src/lib/session-cookie.ts`（有 11 条单测），脚本只做「读文件 + 打网络 + 打人话」。脚本用 `.mts` 是因为 `tsc --noEmit` 不接受 `import "./x.ts"` 的写法（TS5097），`.mts` 不在 `tsconfig` 的 `**/*.ts` 里、又被 Node 当 ESM，正好绕开。
- cookie 有三种真实形状都要认：`base64-<b64>` 单条、`.0/.1` 分片、旧版数组；`sb-…-auth-token-flow-…-code-verifier` 那种流程 cookie **不算会话**（认错名字就会解出一堆数字键）。

### 10.1 换完必须写回（2026-12-01 的真事故）

自检为了判断「还能不能用」，必须**真的**拿 refresh token 去换一次。而 Supabase 的 refresh token 是**一次一换**的：换成功的同时旧的就作废。

第一版自检只换不写回，后果是：自检一跑，那份 `state.json` 当场变成废票；下一次无论自检还是用例，得到的都是

```
{"code":400,"error_code":"refresh_token_already_used","msg":"Invalid Refresh Token: Already Used"}
```

然后被迫再手工登录一次——「跑一次就没」比不检查更糟。

现在的修法两处：

| 位置 | 做什么 |
|---|---|
| `scripts/check-auth-state.mts` | refresh 成功后把新 token **写回** `state.json`：只改 `access_token / refresh_token / expires_at / expires_in / token_type`，其余字段（`user` 等）原样保留，值重新 `base64-` 编码 |
| `tests/e2e/cloud.spec.ts` 的 `test.afterEach` | 每场跑完 `context.storageState({ path: AUTH_STATE })` 存回原处——用例跑的过程中浏览器也轮换过一次，不存回同样会废 |

写回时**只在真有会话时才写**（`parseSessionCookie` 认不出来就不写），免得某场「登出类」用例把文件写成空的。

配套单测在 `tests/unit/session-cookie.test.ts` 的 describe「换完要能写回」：原始 JSON 取得出来、编码后能读回、只换 token 三件套而 `user` 不丢、坏结构返回 `null`、只有 flow cookie 时不算会话。

﻿### 10.2 探测云端的「轻量清单」（docs/17 #35，M4-16）

迁移卡片的职责有两半：**数清两边各多少条**、**说出会没掉的那几条叫什么**。
第一版的做法是 `listWorkouts()` / `listDietEntries()` / `listBodyMetrics()` / `listRoutines()` 四路并发——
也就是每次点开数据页，都要把整本日志（含所有组次）从云端下载一遍。几百条以内没感觉，
上千条就是几十 MB 的浪费，而这里真正需要的只有「id + 一处人话标签」。

现在契约多一个方法（30 → 31）：

| 层 | 实现 |
|---|---|
| `JournalAdapter.listJournalLabels(): Promise<JournalLabels>` | 四张表各返回 `{ id, date, sessionName }` / `{ id, date }` / `{ id, name }` |
| 本机实现 | 从 store 里挑字段（不省流量，但契约要一致） |
| 云端实现 | `select("id,date,session_name")` 一类轻列，四路 `Promise.all` |
| 调用方 | `MigrateToCloud` 的 `probeCloud()` 与 `DataTransferPanel` 的导入预览都改用它 |

三条纪律：

1. **结构兼容，不反向 import**：`JournalLabels` 定义在 `src/data/adapters/journal-adapter.ts`，
   与 `features/journal/migration-guard.ts` 的 `LabeledBag` **结构一致**（能直接喂给 `diffStores` / `lostLabels`），
   但数据层不许 import 视图层类型。
2. **不许顺手把重字段带出来**：单测 `tests/unit/journal-labels.test.ts` 断言
   `Object.keys(labels.workouts[0]).sort()` 恰好是 `["date", "id", "sessionName"]`——
   一旦有人图省事改成 `...workout`，这条立刻红。
3. **契约变更要同步守门**：`tests/unit/journal-adapter.test.ts` 的 `METHODS` 列表与长度（31）一起改，
   否则「实现完备」这件事没人盯着。
