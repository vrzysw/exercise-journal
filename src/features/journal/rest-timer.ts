/**
 * 组间休息的纯逻辑。
 *
 * 为什么单独放一个文件：倒计时的坑几乎全在边界上——剩 0.4 秒该显示 1 秒还是 0、
 * 加时能不能把剩余加到负数、暂停时按加时该怎么算。这些不依赖 React 和 DOM，
 * 放纯函数里能把边界测干净；组件只负责把状态摆上屏幕。
 */

export const DEFAULT_REST_SECONDS = 90;
export const REST_MIN_SECONDS = 15;
export const REST_MAX_SECONDS = 600;
export const REST_STEP_SECONDS = 15;

/** 把任意输入收成 15–600 秒；非数字回落默认 90。 */
export function clampRestSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_REST_SECONDS;
  return Math.min(REST_MAX_SECONDS, Math.max(REST_MIN_SECONDS, Math.round(seconds)));
}

export function restDurationMs(seconds: number = DEFAULT_REST_SECONDS): number {
  return clampRestSeconds(seconds) * 1000;
}

/**
 * 秒表式显示：向上取整到秒，免得「剩 0.2 秒」一直显示 0:00 却没结束。
 * 1:30、0:05、0:00。
 */
export function formatRestClock(remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** 加减时。下限 0（到 0 就结束），上限 10 分钟。 */
export function adjustRemainingMs(remainingMs: number, deltaSeconds: number): number {
  const next = remainingMs + deltaSeconds * 1000;
  return Math.min(REST_MAX_SECONDS * 1000, Math.max(0, Math.round(next)));
}
