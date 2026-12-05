-- EXPLAIN 3/3：进度汇总（按动作 group by，M6-6 的 exercise_summary 形状）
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
