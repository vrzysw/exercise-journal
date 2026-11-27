-- ═══════════════════════════════════════════════════════════════════════════
-- 双账号 RLS 自检（完整版）：A 写入 → B 看不见/改不动/删不掉 → A 仍能看到
--
-- 怎么用（Supabase Dashboard → SQL Editor → New query）：
--   1. 把下面两处 '填账号A的邮箱' / '填账号B的邮箱' 换成两个测试账号的邮箱；
--   2. 全选 → Run（Ctrl+Enter）；
--   3. 看输出里的四个读数：b_sees = 0、UPDATE 0、DELETE 0、a_still_there = 1。
--
-- 为什么整段包在 begin / rollback 里：
--   自检不该留下任何痕迹。所有插入/更新/删除最后都回滚，
--   库里的真实数据一条不动（跑完 select count(*) 复核也可以）。
--
-- 为什么不用手写 uuid：
--   先用默认身份（SQL Editor 里是超级权限）把两个 uuid 取进会话变量 app.a / app.b，
--   之后每个身份段只用 current_setting 取，避免把 uuid 抄错。
--   注意：set_config(..., false) = 会话级，必须和下面的 begin 在同一个 Run 里执行。
-- ═══════════════════════════════════════════════════════════════════════════

-- ① 取两个账号的 uuid（这两行的输出是 a / b，能证明邮箱没写错）
select set_config('app.a', (select id::text from auth.users where email = '填账号A的邮箱'), false) as a,
       set_config('app.b', (select id::text from auth.users where email = '填账号B的邮箱'), false) as b;

begin;

-- ② 以 A 的身份插一条训练记录
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('app.a'), 'role', 'authenticated')::text, true);
select auth.uid() as i_am_a;  -- 期望 = A 的 uuid

insert into public.workouts (owner_id, id, date, session_name, revision)
values (auth.uid(), 'w-rls-b-sees', '2026-11-27', 'RLS b_sees 自检', 1);
reset role;

-- ③ 换成 B：看不见、改不动、删不掉
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('app.b'), 'role', 'authenticated')::text, true);
select auth.uid() as i_am_b;  -- 期望 = B 的 uuid（且不等于 A）

select count(*) as b_sees
from public.workouts
where id = 'w-rls-b-sees';                       -- 期望 0

update public.workouts
set session_name = 'B 想改'
where id = 'w-rls-b-sees';                       -- 期望 UPDATE 0

delete from public.workouts
where id = 'w-rls-b-sees';                       -- 期望 DELETE 0
reset role;

-- ④ 回到 A：那条记录还在，名字没被改
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('app.a'), 'role', 'authenticated')::text, true);
select count(*) as a_still_there,
       coalesce(max(session_name), '(没了)') as name_unchanged
from public.workouts
where id = 'w-rls-b-sees';                       -- 期望 1 / 'RLS b_sees 自检'
reset role;

rollback;

-- ⑤ 复核：库里的真实数据一条没动（期望和跑之前一样）
select count(*) as workouts_after_check from public.workouts;


-- ───────────────────────────────────────────────────────────────────────────
-- 备用写法：如果 current_setting('app.a') 返回空（SQL Editor 每条语句换了会话），
-- 就绕开它会话变量，把 uuid 直接写进 claims JSON 里。
--
-- ⚠️ 两个常见抄错（都试过）：
--   1. 不要写成 auth.uid('74628a5e-…') —— auth.uid() **不接受参数**，
--      Postgres 会报 `42601 trailing junk after numeric literal`；
--   2. uuid 必须带引号，并且是写进 claims 的 "sub" 里，不是写进 auth.uid()。
--
-- begin;
--   set local role authenticated;
--   select set_config('request.jwt.claims',
--     '{"sub":"74628a5e-f7d4-41fe-aba4-fb77a8d2453a","role":"authenticated"}', true);
--   select auth.uid() as i_am_a;
--   insert into public.workouts (owner_id, id, date, session_name, revision)
--   values (auth.uid(), 'w-rls-b-sees', '2026-11-27', 'RLS b_sees 自检', 1);
--   reset role;
--
--   set local role authenticated;
--   select set_config('request.jwt.claims',
--     '{"sub":"<把这一处换成B的uuid>","role":"authenticated"}', true);
--   select count(*) as b_sees from public.workouts where id = 'w-rls-b-sees';   -- 期望 0
--   update public.workouts set session_name = 'B 想改' where id = 'w-rls-b-sees'; -- 期望 UPDATE 0
--   delete from public.workouts where id = 'w-rls-b-sees';                        -- 期望 DELETE 0
--   reset role;
--
--   set local role authenticated;
--   select set_config('request.jwt.claims',
--     '{"sub":"74628a5e-f7d4-41fe-aba4-fb77a8d2453a","role":"authenticated"}', true);
--   select count(*) as a_still_there from public.workouts where id = 'w-rls-b-sees'; -- 期望 1
--   reset role;
-- rollback;
--
-- A 的 uuid 已经填好（上一轮自检截图里出现过）：
--   74628a5e-f7d4-41fe-aba4-fb77a8d2453a
-- B 的 uuid：Authentication → Users → 目标账号右侧 ⋯ → Copy user UUID。
-- ───────────────────────────────────────────────────────────────────────────
