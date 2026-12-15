-- 0006 匿名访问统计（M15-1，2026-12-15）
--
-- 目的：回答四个问题——本周多少人、多少人试记、多少人登录、多少人记了第二次；
-- 并按 utm_campaign 归因「哪条笔记带来多少访问 / 试记 / 登录」。
--
-- 设计原则（与 docs/42-analytics.md 一致）：
-- 1. **第一方**：事件发到站内 /api/track，由服务端写 Supabase；不引第三方分析脚本。
-- 2. **不存身份**：只存浏览器生成的匿名随机 id（anon_id），不存邮箱、不存 IP、不存训练内容。
-- 3. **只进不出**：anon / authenticated 只能 INSERT 原表，不能 SELECT / UPDATE / DELETE；
--    读聚合只走 security definer 函数 analytics_summary，返回计数不返回明细。
-- 4. 幂等：可重复执行。

create table if not exists public.analytics_events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  event        text not null check (event in ('page_view', 'workout_logged', 'login')),
  anon_id      text not null check (anon_id ~ '^[A-Za-z0-9_-]{6,64}$'),
  path         text not null default '' check (char_length(path) <= 160),
  utm_source   text check (char_length(utm_source) <= 64),
  utm_medium   text check (char_length(utm_medium) <= 64),
  utm_campaign text check (char_length(utm_campaign) <= 64),
  meta         jsonb not null default '{}'::jsonb check (pg_column_size(meta) <= 2048)
);

create index if not exists analytics_events_created_idx
  on public.analytics_events (created_at);
create index if not exists analytics_events_anon_idx
  on public.analytics_events (anon_id);
create index if not exists analytics_events_campaign_idx
  on public.analytics_events (utm_campaign)
  where utm_campaign is not null;

alter table public.analytics_events enable row level security;

-- 只允许写入；没有任何 select / update / delete 策略 → 匿名角色拿不到明细行
drop policy if exists analytics_events_insert_any on public.analytics_events;
create policy analytics_events_insert_any on public.analytics_events
  for insert to anon, authenticated
  with check (
    event in ('page_view', 'workout_logged', 'login')
    and anon_id ~ '^[A-Za-z0-9_-]{6,64}$'
    and char_length(path) <= 160
    and (utm_source is null or char_length(utm_source) <= 64)
    and (utm_medium is null or char_length(utm_medium) <= 64)
    and (utm_campaign is null or char_length(utm_campaign) <= 64)
    and pg_column_size(meta) <= 2048
  );

revoke all on table public.analytics_events from public, anon, authenticated;
grant insert on table public.analytics_events to anon, authenticated;
grant usage, select on sequence public.analytics_events_id_seq to anon, authenticated;

-- 聚合：输入时间窗起点（null = 全部），输出匿名计数，不含任何明细行。
-- 口径：
--   visitors = 窗口内出现过任意事件的匿名 id 数（近似人数：同一浏览器一个 id；不是真人身份）
--   trial    = 至少 1 条 workout_logged 的匿名 id 数（「试记一笔」）
--   login    = 至少 1 条 login 的匿名 id 数
--   second   = 记了第二次：workout_logged 次数 >= 2，或事件里携带的累计记录数 total >= 2
--   by_campaign = 按该匿名 id 在窗口内**最近一次**带 utm_campaign 的访问归因；没有则 (direct)
create or replace function public.analytics_summary(p_since timestamptz default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with base as (
  select e.created_at, e.event, e.anon_id, e.utm_source, e.utm_campaign, e.meta
  from public.analytics_events e
  where p_since is null or e.created_at >= p_since
),
per_anon as (
  select
    b.anon_id,
    count(*) filter (where b.event = 'page_view') as page_views,
    count(*) filter (where b.event = 'workout_logged') as workouts,
    count(*) filter (where b.event = 'login') as logins,
    coalesce(
      max((b.meta ->> 'total')::int) filter (
        where b.event = 'workout_logged' and (b.meta ->> 'total') ~ '^[0-9]{1,6}$'
      ),
      0
    ) as max_total
  from base b
  group by b.anon_id
),
attributed as (
  select
    p.*,
    coalesce(c.utm_campaign, '(direct)') as campaign,
    coalesce(c.utm_source, '') as source
  from per_anon p
  left join lateral (
    select b.utm_campaign, b.utm_source
    from base b
    where b.anon_id = p.anon_id and b.utm_campaign is not null
    order by b.created_at desc
    limit 1
  ) c on true
),
by_campaign as (
  select
    campaign,
    source,
    count(*) as visitors,
    count(*) filter (where workouts >= 1) as trial,
    count(*) filter (where logins >= 1) as login,
    count(*) filter (where greatest(workouts, max_total) >= 2) as second
  from attributed
  group by campaign, source
)
select jsonb_build_object(
  'since', p_since,
  'until', now(),
  'visitors', (select count(*) from per_anon),
  'trial', (select count(*) from per_anon where workouts >= 1),
  'login', (select count(*) from per_anon where logins >= 1),
  'second', (select count(*) from per_anon where greatest(workouts, max_total) >= 2),
  'events', jsonb_build_object(
    'page_view', (select count(*) from base where event = 'page_view'),
    'workout_logged', (select count(*) from base where event = 'workout_logged'),
    'login', (select count(*) from base where event = 'login')
  ),
  'by_campaign', coalesce((
    select jsonb_agg(jsonb_build_object(
      'campaign', campaign,
      'source', source,
      'visitors', visitors,
      'trial', trial,
      'login', login,
      'second', second
    ) order by visitors desc, campaign)
    from by_campaign
  ), '[]'::jsonb)
);
$$;

revoke all on function public.analytics_summary(timestamptz) from public;
grant execute on function public.analytics_summary(timestamptz) to anon, authenticated;
