import type { WorkoutLog } from "./journal";

/**
 * 训练进阶建议（#18，2026-12-13）。
 *
 * 规则是保守的、可解释的，而且**只建议不自动填**：
 *  - 上次这一动作「完成了目标次数」且 RPE ≤ 8 才加；
 *  - 上肢 +2.5%、下肢 +5%，都取 2.5 kg 的整数倍（普通杠铃片/可调哑铃都够用）；
 *  - 单次最多 +10 kg，避免「上次 5 次就翻倍」这种事故；
 *  - 数据不够（没练过 / 没记 RPE / 次数不达标）就给「保持」，不猜。
 *
 * 为什么不用 1RM 百分比：库里 1RM 是 Epley 估算，误差随次数放大；
 * 「上次做到 N 次」是用户自己写下的、能复核的事实。
 */

export interface LastSetPerformance {
  weightKg: number;
  reps: number;
  rpe?: number | null;
}

export interface ProgressionSuggestion {
  /** null = 还没有可参考的上次记录 */
  weightKg: number | null;
  /** 给界面直接用的一句话，别让页面再拼 */
  reason: string;
  increased: boolean;
}

export interface ProgressionOptions {
  /** 目标次数（默认 8）——「上次 8 次达标」才加 */
  targetReps?: number;
  /** RPE 上限（默认 8）——没记 RPE 不拦 */
  maxRpe?: number;
  /** 下肢动作（蹲/铰链/负重行走）用 5%，其余 2.5% */
  lowerBody?: boolean;
  /** 配重步进（默认 2.5 kg） */
  stepKg?: number;
}

export const DEFAULT_TARGET_REPS = 8;
export const DEFAULT_MAX_RPE = 8;
export const DEFAULT_STEP_KG = 2.5;
export const MAX_INCREASE_KG = 10;

const roundToStep = (value: number, step: number) => Math.round(value / step) * step;

export function suggestNextWeight(
  last: LastSetPerformance | null | undefined,
  options: ProgressionOptions = {},
): ProgressionSuggestion {
  const targetReps = options.targetReps ?? DEFAULT_TARGET_REPS;
  const maxRpe = options.maxRpe ?? DEFAULT_MAX_RPE;
  const step = options.stepKg ?? DEFAULT_STEP_KG;

  if (!last || !(last.weightKg > 0) || !(last.reps > 0)) {
    return { weightKg: null, reason: "这条动作还没有可参考的上次记录", increased: false };
  }

  const weight = last.weightKg;
  const held = `${weight} kg × ${last.reps} 次`;
  const rpeText = typeof last.rpe === "number" ? `（RPE ${last.rpe}）` : "";

  if (last.reps < targetReps) {
    return { weightKg: weight, reason: `上次 ${held}${rpeText}，还没到 ${targetReps} 次，先保持`, increased: false };
  }
  if (typeof last.rpe === "number" && last.rpe > maxRpe) {
    return { weightKg: weight, reason: `上次 ${held}（RPE ${last.rpe}）偏吃力，先保持`, increased: false };
  }

  const percent = options.lowerBody ? 0.05 : 0.025;
  const raw = weight * (1 + percent);
  const capped = Math.min(raw, weight + MAX_INCREASE_KG);
  let next = roundToStep(capped, step);
  if (next <= weight) next = roundToStep(weight + step, step);

  const percentText = Math.round(percent * 100);
  return {
    weightKg: next,
    reason: `上次 ${held}${rpeText} 达标，加 ${percentText}% → ${next} kg`,
    increased: next > weight,
  };
}

/**
 * 从最近训练里找这条动作「最近一次有重量的那组」。
 * 只看当前记录之前（这里不做时间过滤，页面传进来的就是最近列表）。
 */
export function findLastSet(logs: readonly WorkoutLog[], exerciseId: string): LastSetPerformance | null {
  for (const log of logs) {
    const sets = log.sets.filter((set) => set.exerciseId === exerciseId && set.weightKg > 0);
    if (sets.length === 0) continue;
    const best = sets.reduce((a, b) => (b.weightKg > a.weightKg ? b : a));
    return { weightKg: best.weightKg, reps: best.reps, rpe: best.rpe ?? null };
  }
  return null;
}
