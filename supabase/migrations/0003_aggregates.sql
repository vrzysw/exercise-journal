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
