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

## 7. 适配器骨架

`src/data/adapters/remote-journal-adapter.ts` 已经存在，但**每个方法都抛**
`远程适配器还没接线（M3-3）`。

为什么不写个「看起来能跑」的半成品：假实现最坏的结果不是报错，而是**安静地少几条记录**。
空数组会让人以为「数据丢了」，抛错至少会立刻显示出来。

表映射写在那个文件头部：`workouts`/`workout_sets`、`body_metrics`、`diet_entries`、
`routines`/`routine_items`、`profiles`。

## 8. M3-3 要做的（还没做）

1. 装 `@supabase/supabase-js`，用 URL + anon key 建 client；
2. `remoteJournalAdapter` 逐个方法实现（写走 `upsert`，`workouts` 与 `workout_sets` 在同一个事务里删旧插新）；
3. 邮箱魔法链接登录（`signInWithOtp`）、会话持久化；
4. 「本地日志 → 云端」的一次性迁移（复用 M2-5 的导出格式，不新写格式）；
5. 离线队列与 LWW（施工图 M3-4 的内容，先留接口）。

## 9. 验收读数（M3-2）

| 项目 | 结果 |
|---|---|
| `supabase/migrations/0001_init.sql` | 7 张表 + 28 条策略 + 7 条 grant + 4 个 `updated_at` 触发器 |
| `tests/unit/backend-schema.test.ts` | 静态读 SQL：每张表都开 RLS、每张表 4 条策略且都含 `auth.uid()`、没有给 anon 授权、子表有 `on delete cascade` |
| `tests/unit/remote-adapter.test.ts` | 骨架 29 个方法齐全、调用即抛、报错文案一致 |
| 真库验证 | **待用户跑迁移**（第 4 节）后才成立；脚本本身不依赖真实钥匙 |
