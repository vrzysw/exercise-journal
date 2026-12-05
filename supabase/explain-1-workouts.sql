-- EXPLAIN 1/3：训练列表第一页（日期倒序取 50 条）
-- 整段粘贴到 Supabase SQL Editor → Run，把结果里唯一的 QUERY PLAN 单元格复制回来。
explain (analyze, buffers)
select id, date, session_name, duration_min, note, revision, created_at, updated_at
from public.workouts
where owner_id = '9c489ec1-2ba4-4520-951b-13cc7cbf4f37'
order by date desc, created_at desc
limit 50;
