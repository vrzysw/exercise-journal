-- EXPLAIN 2/3：某个动作的全部有效组（M6-6 的动作历史形状）
-- 这一条是重点：workout_sets 原来只有 (owner_id, workout_id, position) 主键，
-- 0004 补了 (owner_id, exercise_id) 之后，这里应看到 Index Scan/Bitmap Index Scan。
explain (analyze, buffers)
select ws.workout_id, ws.position, ws.weight_kg, ws.reps
from public.workout_sets ws
where ws.owner_id = '9c489ec1-2ba4-4520-951b-13cc7cbf4f37'
  and ws.exercise_id = 'x-bench-press'
  and ws.reps > 0
  and ws.weight_kg >= 0;
