-- 阶段三 M6-8：三条 EXPLAIN（只读，不改数据）
--
-- 用法：Supabase Dashboard → SQL Editor → 全部粘贴 → Run。
-- 把结果整段贴回来（或至少贴出每个计划里的 "Scan" 行）。
-- owner_id 用的是压测账号 1759487344@qq.com（user 9c489ec1-2ba4-4520-951b-13cc7cbf4f37）；
-- 换成你自己的账号也能看，但用压测账号才和 docs/30 的读数同源。

-- 1) 列表页第一页：训练按日期倒序取 50 条
explain (analyze, buffers)
select id, date, session_name, duration_min, note, revision, created_at, updated_at
from public.workouts
where owner_id = '9c489ec1-2ba4-4520-951b-13cc7cbf4f37'
order by date desc, created_at desc
limit 50;

-- 2) 动作历史：某个动作的全部有效组（M6-6 的 exercise_records 走这条形状）
explain (analyze, buffers)
select ws.workout_id, ws.position, ws.weight_kg, ws.reps
from public.workout_sets ws
where ws.owner_id = '9c489ec1-2ba4-4520-951b-13cc7cbf4f37'
  and ws.exercise_id = 'x-bench-press'
  and ws.reps > 0
  and ws.weight_kg >= 0;

-- 3) 进度汇总：按动作聚合（M6-6 的 exercise_summary 走这条形状）
explain (analyze, buffers)
select ws.exercise_id,
       count(distinct ws.workout_id) as sessions,
       count(*) as set_count,
       sum(ws.weight_kg * ws.reps) as volume_kg,
       max(ws.weight_kg) as top_set_kg,
       max(ws.reps) as max_reps,
       max(w.date) as last_date
from public.workout_sets ws
join public.workouts w
  on w.owner_id = ws.owner_id and w.id = ws.workout_id
where ws.owner_id = '9c489ec1-2ba4-4520-951b-13cc7cbf4f37'
  and ws.reps > 0
  and ws.weight_kg >= 0
group by ws.exercise_id;

-- 附加（可选）：看看现有索引到底有哪些
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('workouts', 'workout_sets', 'body_metrics', 'diet_entries', 'routines')
order by tablename, indexname;
