-- 0001_init.sql —— 日志域的云端表结构（M3-2）
--
-- 怎么用：Supabase Dashboard → SQL Editor → 新建查询 → 整份粘贴 → Run。
-- 这份脚本可以重复跑（建表都是 if not exists，策略先 drop 再建），
-- 所以改坏了重跑一遍就行，不会出现「已经存在」的报错。
--
-- 三条底线（和本地实现一一对应）：
--   1. 每张表都有 owner_id，并且 = auth.uid()，别人的行连读都读不到；
--   2. id 用 text 而不是 uuid：本地 id 是 `w-…`/`b-…`/`d-…`/`r-…`，
--      换成 uuid 会让「导出 → 导入」在 id 上对不上，撤销/冲突检测全部失效；
--   3. 主键是 (owner_id, id)：同一个 id 在两个账号下互不干扰。

create extension if not exists "pgcrypto";

-- ── updated_at 自动维护 ────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── profiles：账号的展示名（暂时只有一列，留给 M3-4 的「个人资料」）──────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── workouts：一次训练 ────────────────────────────────────────────────
create table if not exists public.workouts (
  owner_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  session_name text not null,
  duration_min integer,
  note text,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id),
  constraint workouts_session_name_length check (char_length(session_name) between 1 and 40),
  constraint workouts_duration_range check (duration_min is null or duration_min between 1 and 600)
);

-- ── workout_sets：训练里的一组（顺序由 position 保留）──────────────────
create table if not exists public.workout_sets (
  owner_id uuid not null references auth.users (id) on delete cascade,
  workout_id text not null,
  position integer not null,
  exercise_id text not null,
  reps integer not null,
  weight_kg numeric(7, 2) not null default 0,
  rpe numeric(3, 1),
  primary key (owner_id, workout_id, position),
  constraint workout_sets_parent foreign key (owner_id, workout_id)
    references public.workouts (owner_id, id) on delete cascade,
  constraint workout_sets_reps_range check (reps between 1 and 100),
  constraint workout_sets_weight_range check (weight_kg >= 0 and weight_kg <= 1000),
  constraint workout_sets_rpe_range check (rpe is null or (rpe >= 1 and rpe <= 10))
);

-- ── body_metrics：身体指标（一个日期一条快照）──────────────────────────
create table if not exists public.body_metrics (
  owner_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  weight_kg numeric(5, 1),
  waist_cm numeric(5, 1),
  body_fat_pct numeric(4, 1),
  note text,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id),
  constraint body_metrics_weight_range check (weight_kg is null or weight_kg between 20 and 400),
  constraint body_metrics_waist_range check (waist_cm is null or waist_cm between 0 and 300),
  constraint body_fat_range check (body_fat_pct is null or body_fat_pct between 0 and 70)
);

-- ── diet_entries：饮食记录（只存 foodId + 克数，宏量由食物库派生）──────
create table if not exists public.diet_entries (
  owner_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date date not null,
  slot text not null,
  food_id text not null,
  grams numeric(7, 1) not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, id),
  constraint diet_entries_slot_allowed check (
    slot in ('breakfast', 'lunch', 'dinner', 'snack', 'pre-workout', 'post-workout')
  ),
  constraint diet_entries_grams_range check (grams > 0 and grams <= 5000)
);

-- ── routines / routine_items：训练计划模板 ─────────────────────────────
create table if not exists public.routines (
  owner_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  note text,
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id),
  constraint routines_name_length check (char_length(name) between 1 and 40)
);

create table if not exists public.routine_items (
  owner_id uuid not null references auth.users (id) on delete cascade,
  routine_id text not null,
  position integer not null,
  exercise_id text not null,
  target_sets integer not null,
  target_reps integer not null,
  note text,
  primary key (owner_id, routine_id, position),
  constraint routine_items_parent foreign key (owner_id, routine_id)
    references public.routines (owner_id, id) on delete cascade,
  constraint routine_items_sets_range check (target_sets between 1 and 12),
  constraint routine_items_reps_range check (target_reps between 1 and 100)
);

-- ── 索引：列表页都按「我的 + 日期倒序」取 ──────────────────────────────
create index if not exists workouts_owner_date_idx on public.workouts (owner_id, date desc, created_at desc);
create index if not exists body_metrics_owner_date_idx on public.body_metrics (owner_id, date desc);
create index if not exists diet_entries_owner_date_idx on public.diet_entries (owner_id, date desc);
create index if not exists routines_owner_updated_idx on public.routines (owner_id, updated_at desc);

-- ── updated_at 触发器 ─────────────────────────────────────────────────
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists workouts_set_updated_at on public.workouts;
create trigger workouts_set_updated_at
  before update on public.workouts
  for each row execute function public.set_updated_at();

drop trigger if exists body_metrics_set_updated_at on public.body_metrics;
create trigger body_metrics_set_updated_at
  before update on public.body_metrics
  for each row execute function public.set_updated_at();

drop trigger if exists routines_set_updated_at on public.routines;
create trigger routines_set_updated_at
  before update on public.routines
  for each row execute function public.set_updated_at();

-- ── 行级安全：先全部关死，再只给本人开 ────────────────────────────────
alter table public.profiles enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_sets enable row level security;
alter table public.body_metrics enable row level security;
alter table public.diet_entries enable row level security;
alter table public.routines enable row level security;
alter table public.routine_items enable row level security;

-- profiles：只能读改自己的那一行（插入由触发器/迁移完成，先给 insert 也无害）
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete to authenticated using (id = auth.uid());

-- workouts
drop policy if exists workouts_select_own on public.workouts;
create policy workouts_select_own on public.workouts
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists workouts_insert_own on public.workouts;
create policy workouts_insert_own on public.workouts
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists workouts_update_own on public.workouts;
create policy workouts_update_own on public.workouts
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists workouts_delete_own on public.workouts;
create policy workouts_delete_own on public.workouts
  for delete to authenticated using (owner_id = auth.uid());

-- workout_sets
drop policy if exists workout_sets_select_own on public.workout_sets;
create policy workout_sets_select_own on public.workout_sets
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists workout_sets_insert_own on public.workout_sets;
create policy workout_sets_insert_own on public.workout_sets
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists workout_sets_update_own on public.workout_sets;
create policy workout_sets_update_own on public.workout_sets
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists workout_sets_delete_own on public.workout_sets;
create policy workout_sets_delete_own on public.workout_sets
  for delete to authenticated using (owner_id = auth.uid());

-- body_metrics
drop policy if exists body_metrics_select_own on public.body_metrics;
create policy body_metrics_select_own on public.body_metrics
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists body_metrics_insert_own on public.body_metrics;
create policy body_metrics_insert_own on public.body_metrics
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists body_metrics_update_own on public.body_metrics;
create policy body_metrics_update_own on public.body_metrics
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists body_metrics_delete_own on public.body_metrics;
create policy body_metrics_delete_own on public.body_metrics
  for delete to authenticated using (owner_id = auth.uid());

-- diet_entries
drop policy if exists diet_entries_select_own on public.diet_entries;
create policy diet_entries_select_own on public.diet_entries
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists diet_entries_insert_own on public.diet_entries;
create policy diet_entries_insert_own on public.diet_entries
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists diet_entries_update_own on public.diet_entries;
create policy diet_entries_update_own on public.diet_entries
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists diet_entries_delete_own on public.diet_entries;
create policy diet_entries_delete_own on public.diet_entries
  for delete to authenticated using (owner_id = auth.uid());

-- routines
drop policy if exists routines_select_own on public.routines;
create policy routines_select_own on public.routines
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists routines_insert_own on public.routines;
create policy routines_insert_own on public.routines
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists routines_update_own on public.routines;
create policy routines_update_own on public.routines
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists routines_delete_own on public.routines;
create policy routines_delete_own on public.routines
  for delete to authenticated using (owner_id = auth.uid());

-- routine_items
drop policy if exists routine_items_select_own on public.routine_items;
create policy routine_items_select_own on public.routine_items
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists routine_items_insert_own on public.routine_items;
create policy routine_items_insert_own on public.routine_items
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists routine_items_update_own on public.routine_items;
create policy routine_items_update_own on public.routine_items
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists routine_items_delete_own on public.routine_items;
create policy routine_items_delete_own on public.routine_items
  for delete to authenticated using (owner_id = auth.uid());

-- ── 授权：建项目时关掉了「自动暴露新表」，所以这里必须显式授权 ─────────
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.workouts to authenticated;
grant select, insert, update, delete on public.workout_sets to authenticated;
grant select, insert, update, delete on public.body_metrics to authenticated;
grant select, insert, update, delete on public.diet_entries to authenticated;
grant select, insert, update, delete on public.routines to authenticated;
grant select, insert, update, delete on public.routine_items to authenticated;

-- 匿名（未登录）一律不给：日志是私有数据，连表名都不该让 anon 摸到
revoke all on public.profiles from anon;
revoke all on public.workouts from anon;
revoke all on public.workout_sets from anon;
revoke all on public.body_metrics from anon;
revoke all on public.diet_entries from anon;
revoke all on public.routines from anon;
revoke all on public.routine_items from anon;

-- ── 登录后自动建一行 profiles ─────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
