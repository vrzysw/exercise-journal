"use client";

/**
 * 「开练时随手改目标组次」的计算部分（docs/17 #22）。
 *
 * 场景：计划里写的是 4×8，但今天状态好想练 5 组；或者器械被占，改成 3 组先练别的。
 * 以前只能退出去改计划、再重新点「从这份开始练」——一次决策要跳两个页面。
 *
 * 两条刻意的规则：
 *   1. **改的是这一次的组次行，不是计划本身。** 计划要不要跟着改，由用户按
 *      「存回计划」显式决定——一次状态差的训练不该反写模板（与 M2-4 的约定一致）。
 *   2. **加减组数保留已填的重量 / RPE。** 多出来的行复制最后一行（健身房里
 *      「再加一组一样的」是常态），少掉的行从尾部删，前面的填过的值一个字都不动。
 */

export interface EditableSet {
  exerciseId: string;
  reps: string;
  weightKg: string;
  rpe: string;
}

export const MIN_TARGET_SETS = 1;
export const MAX_TARGET_SETS = 12;
export const MIN_TARGET_REPS = 1;
export const MAX_TARGET_REPS = 100;

export function clampTargetSets(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET_SETS;
  return Math.min(MAX_TARGET_SETS, Math.max(MIN_TARGET_SETS, Math.trunc(value)));
}

export function clampTargetReps(value: number): number {
  if (!Number.isFinite(value)) return MIN_TARGET_REPS;
  return Math.min(MAX_TARGET_REPS, Math.max(MIN_TARGET_REPS, Math.trunc(value)));
}

/**
 * 把某个动作的组次行调整成 `targetSets` 行、每组 `targetReps` 次。
 *
 * - 其它动作的行原样保留（顺序不变）；
 * - 目标动作的行：前 `targetSets` 行留下并改次数，多出来的从尾部删掉；
 * - 不够就补在最末一行的紧后面，新行复制该行的重量 / RPE（复制最后一行，不是第一行——
 *   递增组时最后一行才是「刚才那一组」）；
 * - 这个动作一行都没有时，补在列表末尾、重量留空（等当场填）。
 */
export function resizeExerciseRows<T extends EditableSet>(
  sets: readonly T[],
  exerciseId: string,
  targetSets: number,
  targetReps: number,
): T[] {
  const count = clampTargetSets(targetSets);
  const reps = String(clampTargetReps(targetReps));

  const existing = sets.filter((s) => s.exerciseId === exerciseId);
  const last = existing[existing.length - 1] ?? null;

  const out: T[] = [];
  let kept = 0;
  let insertAt = -1;

  for (const set of sets) {
    if (set.exerciseId !== exerciseId) {
      out.push(set);
      continue;
    }
    if (kept < count) {
      out.push({ ...set, reps });
      kept += 1;
      insertAt = out.length;
    }
    // kept 已经够了：这一行是多出来的，丢掉（等于从尾部减组）
  }

  while (kept < count) {
    const base: T = last
      ? { ...last, reps }
      : ({ exerciseId, reps, weightKg: "", rpe: "" } as T);
    const at = insertAt < 0 ? out.length : insertAt;
    out.splice(at, 0, base);
    if (insertAt >= 0) insertAt += 1;
    kept += 1;
  }

  return out;
}

/** 某个动作在这次开练里排了几行（UI 上要显示「3 行」而不是计划里的 4 组） */
export function countExerciseRows(sets: readonly EditableSet[], exerciseId: string): number {
  return sets.filter((s) => s.exerciseId === exerciseId).length;
}
