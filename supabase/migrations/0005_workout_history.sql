-- 0005 训练历史版本（#13，2026-12-13）
--
-- 目标：每次「编辑保存」前，把**改之前**的那一版整条存下来，详情页只读展示「第 N 版」。
-- 不是审计日志：只存训练本体 + 组次，不存谁改的；RLS 仍是 owner-only。
--
-- 为什么在 RPC 里写：0002 的 save_workout 是唯一写入口（离线队列也走它）；
-- 在触发器里写会连「撤销删除」也记一笔，语义更糊。这里只记 update 分支。
--
-- 回填：执行时给现有记录各存一份当前快照（revision 即当前号），不伪造更早的版本。
-- 幂等：表、索引、函数都可重复执行。

create table if not exists public.workout_history (
  owner_id   uuid        not null references auth.users (id) on delete cascade,
  workout_id text        not null,
  revision   integer     not null,
  snapshot   jsonb       not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, workout_id, revision)
);

alter table public.workout_history enable row level security;

drop policy if exists workout_history_select_own on public.workout_history;
create policy workout_history_select_own on public.workout_history
  for select using (owner_id = auth.uid());

drop policy if exists workout_history_insert_own on public.workout_history;
create policy workout_history_insert_own on public.workout_history
  for insert with check (owner_id = auth.uid());

create index if not exists workout_history_owner_workout_idx
  on public.workout_history (owner_id, workout_id, revision desc);

grant select, insert on public.workout_history to authenticated;

-- 回填：现有记录的「当前版本」各存一份（不含更早历史，如实）
insert into public.workout_history (owner_id, workout_id, revision, snapshot, created_at)
select
  w.owner_id,
  w.id,
  w.revision,
  jsonb_build_object(
    'id', w.id,
    'date', w.date,
    'session_name', w.session_name,
    'duration_min', w.duration_min,
    'note', w.note,
    'revision', w.revision,
    'created_at', w.created_at,
    'updated_at', w.updated_at,
    'sets', coalesce(
      (select jsonb_agg(jsonb_build_object(
          'position', s.position,
          'exercise_id', s.exercise_id,
          'reps', s.reps,
          'weight_kg', s.weight_kg,
          'rpe', s.rpe
        ) order by s.position)
       from public.workout_sets s
       where s.owner_id = w.owner_id and s.workout_id = w.id),
      '[]'::jsonb
    )
  ),
  w.updated_at
from public.workouts w
on conflict (owner_id, workout_id, revision) do nothing;

-- save_workout：update 分支先存档再改（与 0002 的返回语义完全一致）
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
    insert into public.workout_history (owner_id, workout_id, revision, snapshot, created_at)
    select
      uid,
      w.id,
      w.revision,
      jsonb_build_object(
        'id', w.id,
        'date', w.date,
        'session_name', w.session_name,
        'duration_min', w.duration_min,
        'note', w.note,
        'revision', w.revision,
        'created_at', w.created_at,
        'updated_at', w.updated_at,
        'sets', coalesce(
          (select jsonb_agg(jsonb_build_object(
              'position', s.position,
              'exercise_id', s.exercise_id,
              'reps', s.reps,
              'weight_kg', s.weight_kg,
              'rpe', s.rpe
            ) order by s.position)
           from public.workout_sets s
           where s.owner_id = uid and s.workout_id = w.id),
          '[]'::jsonb
        )
      ),
      now()
    from public.workouts w
    where w.owner_id = uid and w.id = v_id
    on conflict (owner_id, workout_id, revision) do nothing;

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
