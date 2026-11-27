-- ============================================================================
-- RLS 自检（M3-2）
--
-- 用法：Supabase Dashboard → SQL Editor → 新建查询 → 把下面的代码**按段落**粘贴，
--       每段单独点一次 Run（同一段里的 begin … commit 必须一起跑，否则 set local 不生效）。
--
-- 跑之前先做一件事：把下面两个占位符换成真实 uuid
--   {{UUID_A}}  → Authentication → Users 里第一个测试账号的 UUID
--   {{UUID_B}}  → 第二个测试账号的 UUID
-- 也可以用这段先查出来（只读，不改数据）：
--   select id, email, created_at from auth.users order by created_at;
--
-- 期望结果写在每段的注释里。四段全对，M3-2 的双账号验收才算过。
-- ============================================================================


-- ────────────────────────────────────────────────────────────────────────────
-- ① 结构核对：7 张表都开了 RLS，每张表 4 条策略
--    期望：7 行，全部 rls_enabled = true；策略表 7 行，每行 policies = 4
-- ────────────────────────────────────────────────────────────────────────────
select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('profiles', 'workouts', 'workout_sets', 'body_metrics',
                    'diet_entries', 'routines', 'routine_items')
order by c.relname;

select tablename, count(*) as policies
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'workouts', 'workout_sets', 'body_metrics',
                    'diet_entries', 'routines', 'routine_items')
group by tablename
order by tablename;


-- ────────────────────────────────────────────────────────────────────────────
-- ② 用 A 的身份插一条
--    期望：a_sees = 1（刚插的那条）；a_own = 1（行数等于自己的行数）
--    注意：整段必须一次 Run（begin … commit 之间），否则 set local 会报警告且不生效
-- ────────────────────────────────────────────────────────────────────────────
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"{{UUID_A}}","role":"authenticated"}';

insert into public.workouts (owner_id, id, date, session_name, created_at, updated_at)
values (auth.uid(), 'w-rls-a', current_date, 'RLS 自检 A', now(), now());

select auth.uid() as i_am,
       (select count(*) from public.workouts) as a_sees,
       (select count(*) from public.workouts where owner_id = auth.uid()) as a_own;

commit;


-- ────────────────────────────────────────────────────────────────────────────
-- ③ 换成 B 的身份：看不见 A 的行，也插不进 A 名下
--    期望：b_sees = 0；第二句 insert 报错
--          ERROR: new row violates row-level security policy for table "workouts"
--    报错是**好事**——说明 with check 生效了。
-- ────────────────────────────────────────────────────────────────────────────
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"{{UUID_B}}","role":"authenticated"}';

select auth.uid() as i_am,
       (select count(*) from public.workouts) as b_sees;

-- 故意越权：把 owner_id 写成 A 的 uuid
insert into public.workouts (owner_id, id, date, session_name, created_at, updated_at)
values ('{{UUID_A}}', 'w-rls-hack', current_date, '越权写入', now(), now());

commit;


-- ────────────────────────────────────────────────────────────────────────────
-- ④ 未登录（anon）应当连表都摸不到
--    期望：ERROR: permission denied for table workouts
-- ────────────────────────────────────────────────────────────────────────────
begin;
set local role anon;
select count(*) from public.workouts;
commit;


-- ────────────────────────────────────────────────────────────────────────────
-- ⑤ 收尾：删掉自检数据（SQL Editor 默认是 postgres 超级权限，不受 RLS 限制）
--    期望：DELETE 1（或 2，如果越权那条真插进去了——那就说明 ③ 有问题）
-- ────────────────────────────────────────────────────────────────────────────
select count(*) as before_cleanup from public.workouts where id in ('w-rls-a', 'w-rls-hack');
delete from public.workouts where id in ('w-rls-a', 'w-rls-hack');
select count(*) as after_cleanup from public.workouts where id in ('w-rls-a', 'w-rls-hack');
