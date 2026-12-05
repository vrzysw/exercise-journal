-- 阶段三：执行完 apply-phase3.sql 后跑这一段自检。
-- 期望：5 个函数（save_workout / save_routine / clear_journal / exercise_records / exercise_summary）
--       + workout_sets 上 2 条索引（pkey 与 owner_exercise）。

select p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'save_workout', 'save_routine', 'clear_journal',
    'exercise_records', 'exercise_summary'
  )
order by p.proname;

select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'workout_sets'
order by indexname;
