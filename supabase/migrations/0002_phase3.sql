-- 0002_phase3.sql · 阶段三数据层：把「多次往返」收成一次（M6-1）
--
-- 这一步只做三件事：
--   1) save_workout  —— 主表 + 组次一次写完（原来 3～4 次往返）
--   2) save_routine  —— 计划 + 条目一次写完（原来 3 次往返）
--   3) clear_journal —— 四张主表一次清空（原来 4 次串行 delete，子表靠 cascade）
--
-- 三条纪律（与 0001 一致）：
--   · security invoker：RLS 照常生效，函数里**绝不透传 owner_id**，一律 auth.uid()
--   · 不碰 service_role、不建视图、不写触发器
--   · 整份可重复执行（create or replace / if not exists）
--
-- 索引这一步**不新开**：先跑 docs/28 M6-8 的 EXPLAIN，确实缺再补（候选写在文末注释里）。

-- ── 1) save_workout ─────────────────────────────────────────────────
-- p_workout: { id, date, session_name, duration_min, note, revision, created_at, updated_at }
--   revision 为空/null → 新建（revision = 1）
--   revision 有值       → 乐观锁更新（where revision = p_revision），0 行 → {"status":"conflict"}
-- p_sets:   [{ position, exercise_id, reps, weight_kg, rpe }]
create or replace function public.save_workout(p_workout jsonb, p_sets jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid     uuid := auth.uid();
  v_id    text := nullif(p_workout ->> 'id', '');
  v_rev   integer := nullif(p_workout ->> 'revision', '')::integer;
  v_next  integer;
  v_date  date := nullif(p_workout ->> 'date', '')::date;
  v_name  text := p_workout ->> 'session_name';
  v_dur   integer := nullif(p_workout ->> 'duration_min', '')::integer;
  v_note  text := nullif(p_workout ->> 'note', '');
  v_upd   timestamptz := coalesce(nullif(p_workout ->> 'updated_at', '')::timestamptz, now());
  v_cre   timestamptz := coalesce(nullif(p_workout ->> 'created_at', '')::timestamptz, v_upd);
begin
  if uid is null then
    raise exception '未登录，不能保存训练记录'
      using errcode = '42501';
  end if;
  if v_id is null then
    raise exception '训练记录缺少 id，不能保存'
      using errcode = '22023';
  end if;

  if v_rev is null then
    insert into public.workouts (owner_id, id, date, session_name, duration_min, note, revision, created_at, updated_at)
    values (uid, v_id, v_date, v_name, v_dur, v_note, 1, v_cre, v_upd);
    v_next := 1;
  else
    update public.workouts
       set date        = v_date,
           session_name = v_name,
           duration_min = v_dur,
           note        = v_note,
           revision    = revision + 1,
           updated_at  = v_upd
     where owner_id = uid
       and id = v_id
       and revision = v_rev
    returning revision into v_next;

    if v_next is null then
      -- 别人先改了：不覆盖、不报错，交给上层决定（与 0001 的 updateWorkout 语义一致）
      return jsonb_build_object('status', 'conflict');
    end if;
  end if;

  delete from public.workout_sets
   where owner_id = uid and workout_id = v_id;

  insert into public.workout_sets (owner_id, workout_id, position, exercise_id, reps, weight_kg, rpe)
  select uid, v_id, s.position, s.exercise_id, s.reps, s.weight_kg, s.rpe
    from jsonb_to_recordset(coalesce(p_sets, '[]'::jsonb))
      as s(position integer, exercise_id text, reps integer, weight_kg numeric, rpe numeric);

  return jsonb_build_object('status', 'ok', 'revision', v_next);
end;
$$;

revoke all on function public.save_workout(jsonb, jsonb) from public;
grant execute on function public.save_workout(jsonb, jsonb) to authenticated;

-- ── 2) save_routine ─────────────────────────────────────────────────
-- p_routine: { id, name, note, revision, created_at, updated_at }
-- p_items:   [{ position, exercise_id, target_sets, target_reps, note }]
create or replace function public.save_routine(p_routine jsonb, p_items jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid     uuid := auth.uid();
  v_id    text := nullif(p_routine ->> 'id', '');
  v_rev   integer := nullif(p_routine ->> 'revision', '')::integer;
  v_next  integer;
  v_name  text := p_routine ->> 'name';
  v_note  text := nullif(p_routine ->> 'note', '');
  v_upd   timestamptz := coalesce(nullif(p_routine ->> 'updated_at', '')::timestamptz, now());
  v_cre   timestamptz := coalesce(nullif(p_routine ->> 'created_at', '')::timestamptz, v_upd);
begin
  if uid is null then
    raise exception '未登录，不能保存训练计划'
      using errcode = '42501';
  end if;
  if v_id is null then
    raise exception '训练计划缺少 id，不能保存'
      using errcode = '22023';
  end if;

  if v_rev is null then
    insert into public.routines (owner_id, id, name, note, revision, created_at, updated_at)
    values (uid, v_id, v_name, v_note, 1, v_cre, v_upd);
    v_next := 1;
  else
    update public.routines
       set name       = v_name,
           note       = v_note,
           revision   = revision + 1,
           updated_at = v_upd
     where owner_id = uid
       and id = v_id
       and revision = v_rev
    returning revision into v_next;

    if v_next is null then
      return jsonb_build_object('status', 'conflict');
    end if;
  end if;

  delete from public.routine_items
   where owner_id = uid and routine_id = v_id;

  insert into public.routine_items (owner_id, routine_id, position, exercise_id, target_sets, target_reps, note)
  select uid, v_id, i.position, i.exercise_id, i.target_sets, i.target_reps, i.note
    from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb))
      as i(position integer, exercise_id text, target_sets integer, target_reps integer, note text);

  return jsonb_build_object('status', 'ok', 'revision', v_next);
end;
$$;

revoke all on function public.save_routine(jsonb, jsonb) from public;
grant execute on function public.save_routine(jsonb, jsonb) to authenticated;

-- ── 3) clear_journal ────────────────────────────────────────────────
-- 子表（workout_sets / routine_items）靠 on delete cascade。
-- 一个函数 = 一个事务：要么全清，要么不清（原来 4 次独立请求可能清一半）。
create or replace function public.clear_journal()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception '未登录，不能清空日志'
      using errcode = '42501';
  end if;

  delete from public.workouts     where owner_id = uid;
  delete from public.body_metrics where owner_id = uid;
  delete from public.diet_entries where owner_id = uid;
  delete from public.routines     where owner_id = uid;
end;
$$;

revoke all on function public.clear_journal() from public;
grant execute on function public.clear_journal() to authenticated;

-- ── 索引候选（等 EXPLAIN，不提前开）────────────────────────────────────
-- ① workout_sets 按「我的 + 动作」查进度：owner_id, exercise_id
--    （现有主键是 (owner_id, workout_id, position)，走不到 exercise_id 过滤）
-- ② diet_entries 按「我的 + 日期 + 餐位」查：owner_id, date, slot
-- ③ workouts 的 (owner_id, date desc, created_at desc) 已覆盖列表分页；
--    分页用 range 后若出现大 offset 扫描，再考虑 keyset（date, created_at, id）。

-- ── 变更记录 ────────────────────────────────────────────────────────
-- 2026-12-02：M6-1 初版（save_workout / save_routine / clear_journal）。
-- exercise_records / exercise_summary 两个聚合函数推迟到 M6-6 与口径测试一起进 0003。
