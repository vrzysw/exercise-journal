-- M15-1 匿名访问统计：执行完 0006_analytics.sql 后跑这一段自检（Supabase → SQL Editor 粘贴运行）。
-- 期望：
--   1) 表 analytics_events 存在、RLS 已开启；
--   2) 策略只有 1 条、命令是 INSERT、角色含 anon 与 authenticated（没有任何 SELECT/UPDATE/DELETE 策略）；
--   3) 函数 analytics_summary 存在；
--   4) 汇总能跑通（没有任何事件时各项为 0）。

select c.relname as table_name,
       c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'analytics_events';

select policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename = 'analytics_events'
order by policyname;

select p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'analytics_summary';

select public.analytics_summary() as summary;
