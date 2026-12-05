-- Phase 3 apply: 0002 + 0003 + 0004 (safe to re-run)
-- source: supabase/migrations/*.sql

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


-- 0003_phase3.sql · M6-6 聚合 RPC
--
-- 为什么要有这两个函数：
--   进度页与动作详情现在把 workouts + workout_sets 全表拉到浏览器再算，
--   1000 次训练就是上万行。聚合放数据库里，只回传「每次训练一行」或「每个动作一行」。
--
-- 口径必须与 src/domain/progress.ts 完全一致（docs/22 已定，不许改）：
--   · 容量 = 重量 × 次数；
--   · 次数 ≤ 0 不算（非整数次数同样不算）；
--   · 自重（weight_kg = 0）容量为 0，但仍是有效组；
--   · 1RM 用 Epley：reps = 1 取重量本身，2–12 用 weight × (1 + reps/30)，> 12 不算；
--   · 并列纪录取更早（这里以「每次训练一行」返回，PR 仍由前端按同一顺序扫）；
--   · demo- 前缀的示例数据不参与任何统计；未来日期不计。
--
-- 这两个函数只读，security invoker + RLS 双保险。

-- 候选索引（先 EXPLAIN 再决定要不要建；M6-8 会复核）：
-- create index if not exists workout_sets_owner_exercise_idx
--   on public.workout_sets (owner_id, exercise_id);
-- workouts(owner_id, date desc, created_at desc) 已在 0001 建过。

create or replace function public.exercise_records(
  p_exercise_id text,
  p_today date default current_date
) returns table (
  workout_id text,
  date date,
  session_name text,
  created_at timestamptz,
  set_count integer,
  reps integer,
  volume_kg numeric,
  top_set_kg numeric,
  top_set_reps integer,
  best_set_volume_kg numeric,
  max_reps integer,
  estimated_one_rm_kg numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '还没登录：云端同步需要先登录。' using errcode = '42501';
  end if;

  return query
  with valid_sets as (
    select
      s.workout_id,
      s.position,
      s.reps,
      s.weight_kg,
      (s.weight_kg * s.reps)::numeric as set_volume
    from public.workout_sets s
    where s.owner_id = v_uid
      and s.exercise_id = p_exercise_id
      and s.reps is not null
      and s.reps > 0
      and s.reps = trunc(s.reps)
      and s.weight_kg is not null
      and s.weight_kg >= 0
  ),
  per_workout as (
    select
      v.workout_id,
      count(*)::integer as set_count,
      sum(v.reps)::integer as reps,
      sum(v.set_volume) as volume_kg,
      max(v.weight_kg) as top_set_kg,
      max(v.set_volume) as best_set_volume_kg,
      max(v.reps)::integer as max_reps,
      max(
        case
          when v.reps <= 12 and v.weight_kg > 0 then
            case when v.reps = 1 then v.weight_kg else v.weight_kg * (1 + v.reps / 30.0) end
        end
      ) as estimated_one_rm_kg
    from valid_sets v
    group by v.workout_id
  ),
  top_set as (
    -- 「最重的那一组」：重量并列时取 position 更小的（与领域层「严格大于才替换」一致）
    select distinct on (v.workout_id) v.workout_id, v.reps as top_set_reps
    from valid_sets v
    order by v.workout_id, v.weight_kg desc, v.position asc
  )
  select
    w.id,
    w.date,
    w.session_name,
    w.created_at,
    p.set_count,
    p.reps,
    p.volume_kg,
    p.top_set_kg,
    t.top_set_reps,
    p.best_set_volume_kg,
    p.max_reps,
    p.estimated_one_rm_kg
  from per_workout p
  join top_set t on t.workout_id = p.workout_id
  join public.workouts w on w.owner_id = v_uid and w.id = p.workout_id
  where w.id not like 'demo-%'
    and w.date <= coalesce(p_today, current_date)
  order by w.date asc, w.created_at asc, w.id asc;
end;
$$;

comment on function public.exercise_records(text, date) is
  '某个动作的训练记录（每次训练一行），口径对齐 src/domain/progress.ts。';

create or replace function public.exercise_summary(
  p_today date default current_date
) returns table (
  exercise_id text,
  sessions integer,
  set_count integer,
  reps integer,
  volume_kg numeric,
  top_set_kg numeric,
  max_reps integer,
  last_date date
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '还没登录：云端同步需要先登录。' using errcode = '42501';
  end if;

  return query
  with valid_sets as (
    select s.workout_id, s.exercise_id, s.reps, s.weight_kg
    from public.workout_sets s
    join public.workouts w on w.owner_id = s.owner_id and w.id = s.workout_id
    where s.owner_id = v_uid
      and s.reps is not null
      and s.reps > 0
      and s.reps = trunc(s.reps)
      and s.weight_kg is not null
      and s.weight_kg >= 0
      and w.id not like 'demo-%'
      and w.date <= coalesce(p_today, current_date)
  )
  select
    v.exercise_id,
    count(distinct v.workout_id)::integer as sessions,
    count(*)::integer as set_count,
    sum(v.reps)::integer as reps,
    sum((v.weight_kg * v.reps)::numeric) as volume_kg,
    max(v.weight_kg) as top_set_kg,
    max(v.reps)::integer as max_reps,
    max(w.date) as last_date
  from valid_sets v
  join public.workouts w on w.owner_id = v_uid and w.id = v.workout_id
  group by v.exercise_id
  order by max(w.date) desc, v.exercise_id asc;
end;
$$;

comment on function public.exercise_summary(date) is
  '每个练过的动作一行汇总（进度页用），口径对齐 src/domain/progress.ts。';

revoke all on function public.exercise_records(text, date) from public;
revoke all on function public.exercise_summary(date) from public;
grant execute on function public.exercise_records(text, date) to authenticated;
grant execute on function public.exercise_summary(date) to authenticated;


-- 0004_phase3_indexes.sql · 按 EXPLAIN 复核补的索引（M6-8）
--
-- 依据：用户在 Supabase 上跑 `supabase/explain-phase3.sql` 的 `pg_indexes` 查询，
-- 拿回 9 条索引（2026-12-04）：
--   workouts(owner_id, date desc, created_at desc)      —— 列表页主索引，已有
--   body_metrics(owner_id, date desc)                    —— 已有
--   diet_entries(owner_id, date desc)                    —— 已有
--   routines(owner_id, updated_at desc)                  —— 已有
--   workout_sets_pkey(owner_id, workout_id, position)    —— 只有主键
--
-- 缺口：动作历史（exercise_records）与进度汇总（exercise_summary）都按
-- `owner_id = auth.uid() and exercise_id = ...` 过滤，而 workout_sets 上
-- 没有任何以 exercise_id 开头的索引——现在还能靠主键前缀把本人的行捞出来再过滤，
-- 但训练记录上千条后，这条路径会变成「扫本人的全部组次」。
--
-- 这条索引只解决「按动作找组次」；不覆盖写路径，也不改变 RLS。
-- 可重复执行；建索引本身在 8000 行规模上是秒级。

create index if not exists workout_sets_owner_exercise_idx
  on public.workout_sets (owner_id, exercise_id);

comment on index public.workout_sets_owner_exercise_idx is
  'M6-8：动作历史/进度汇总按 owner_id + exercise_id 过滤（0003 的 RPC 与 M6-6 的适配器）';


