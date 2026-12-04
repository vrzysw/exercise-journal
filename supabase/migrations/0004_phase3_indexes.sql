-- 0004_phase3_indexes.sql · 按 EXPLAIN 复核补的索引（M6-8）
--
-- 依据：用户在 Supabase 上跑 `supabase/explain-phase3.sql` 的 `pg_indexes` 查询，
-- 拿回 9 条索引（2026-12-04）：
--   workouts(owner_id, date desc, created_at desc)      —— 列表页主索引，已有
--   body_metrics(owner_id, date desc)                    —— 已有
--   diet_entries(owner_id, date desc)                    —— 已有
--   routines(owner_id, updated_at desc)                  —— 已有
--   workout_sets_pkey(owner_id, workout_id, position)    —— 只有主键
--
-- 缺口：动作历史（exercise_records）与进度汇总（exercise_summary）都按
-- `owner_id = auth.uid() and exercise_id = ...` 过滤，而 workout_sets 上
-- 没有任何以 exercise_id 开头的索引——现在还能靠主键前缀把本人的行捞出来再过滤，
-- 但训练记录上千条后，这条路径会变成「扫本人的全部组次」。
--
-- 这条索引只解决「按动作找组次」；不覆盖写路径，也不改变 RLS。
-- 可重复执行；建索引本身在 8000 行规模上是秒级。

create index if not exists workout_sets_owner_exercise_idx
  on public.workout_sets (owner_id, exercise_id);

comment on index public.workout_sets_owner_exercise_idx is
  'M6-8：动作历史/进度汇总按 owner_id + exercise_id 过滤（0003 的 RPC 与 M6-6 的适配器）';
