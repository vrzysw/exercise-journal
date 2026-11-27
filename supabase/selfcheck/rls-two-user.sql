-- ═══════════════════════════════════════════════════════════════════════════
-- 双账号 RLS 自检（分段版 v4）
--
-- 为什么一段一段跑：
--   ① Supabase 的 SQL Editor 只显示**最后一条语句**的结果网格；
--   ② 它按**自动提交**执行，`create temp table … on commit drop` 建完立刻就被删，
--      所以不能靠临时表攒读数（v3 之前报 `42P01 relation "_rls_check" does not exist` 就是这个）。
--   于是：每段只做一件事，各看各的结果。
--
-- 怎么改：把下面三处 `REPLACE_WITH_B_UUID` 换成 B 的 uuid。
--   ⚠️ 只换这串字、**不要留花括号**：写成 "{{uuid}}" 会报
--      `22P02 invalid input syntax for type uuid: "{{…}}"`（已经踩过）。
--   正确的样子：'{"sub":"c335f935-75ac-4b1f-a332-0b268ace4b51","role":"authenticated"}'
--   A 的 uuid 已填好：74628a5e-f7d4-41fe-aba4-fb77a8d2453a
--
-- ⚠️ 也别写 auth.uid('74628a5e-…') —— auth.uid() **不接受参数**，身份来自 claims，
--    写错会报 `42601 trailing junk after numeric literal`。
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 第 1 段：以 A 的身份插入一条（期望：网格一行，inserted_id = w-rls-b-sees）──
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"74628a5e-f7d4-41fe-aba4-fb77a8d2453a","role":"authenticated"}', true);
insert into public.workouts (owner_id, id, date, session_name, revision)
values (auth.uid(), 'w-rls-b-sees', '2026-11-27', 'RLS b_sees 自检', 1)
returning id as inserted_id;
commit;


-- ── 第 2 段：换成 B 看（期望：b_sees = 0）─────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"REPLACE_WITH_B_UUID","role":"authenticated"}', true);
select count(*) as b_sees
from public.workouts
where id = 'w-rls-b-sees';
rollback;


-- ── 第 3 段：B 试改（期望：**空网格**，一行都没有 = 改了 0 行）────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"REPLACE_WITH_B_UUID","role":"authenticated"}', true);
update public.workouts
set session_name = 'B 想改'
where id = 'w-rls-b-sees'
returning id;
rollback;


-- ── 第 4 段：B 试删（期望：**空网格**）──────────────────────────────────
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"REPLACE_WITH_B_UUID","role":"authenticated"}', true);
delete from public.workouts
where id = 'w-rls-b-sees'
returning id;
rollback;


-- ── 第 5 段：回到 A 复查（期望：a_still_there = 1，name_unchanged = RLS b_sees 自检）──
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"74628a5e-f7d4-41fe-aba4-fb77a8d2453a","role":"authenticated"}', true);
select count(*) as a_still_there,
       coalesce(max(session_name), '(没了)') as name_unchanged
from public.workouts
where id = 'w-rls-b-sees';
commit;


-- ── 第 6 段：收尾（A 删掉这条自检记录，期望：网格一行，deleted_id）────────
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"74628a5e-f7d4-41fe-aba4-fb77a8d2453a","role":"authenticated"}', true);
delete from public.workouts
where id = 'w-rls-b-sees'
returning id as deleted_id;
commit;


-- 六段全对 = RLS 真的生效：
--   1 插入成功 → 2 b_sees 0 → 3 改 0 行 → 4 删 0 行 → 5 A 那边还在且名字没变 → 6 清理干净
