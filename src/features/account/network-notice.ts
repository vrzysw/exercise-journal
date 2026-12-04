import type { SlowStreak } from "@/lib/telemetry";

/**
 * 「网络有点慢」提示的判定逻辑（M5-5）。
 *
 * 抽成纯函数是为了能直接测：什么时候该亮、什么时候该灭、30 分钟节流怎么算，
 * 都不该藏在一个 React 组件的 effect 里靠肉眼验证。
 */

/** 同一波「慢」在提示熄灭后，30 分钟内不再重复打扰。 */
export const NETWORK_NOTICE_COOLDOWN_MS = 30 * 60_000;

export interface NetworkNoticeInput {
  /** 当前末尾的连续慢（没有就是 null） */
  streak: SlowStreak | null;
  /** 此刻提示是否已经显示 */
  visible: boolean;
  /** 上一次真正显示的时间；0 = 从未显示 */
  lastShownAt: number;
  now: number;
  cooldownMs?: number;
}

export function shouldShowNetworkNotice(input: NetworkNoticeInput): boolean {
  // 没有连续慢 → 一律不显示（恢复一次正常就该灭）
  if (!input.streak) return false;
  // 已经显示且慢还在持续 → 保持显示（不闪、不重复计数）
  if (input.visible) return true;
  // 第一次遇到 → 立刻显示
  if (!input.lastShownAt) return true;

  const cooldown = input.cooldownMs ?? NETWORK_NOTICE_COOLDOWN_MS;
  // 注意用 >=：正好到 30 分钟应重新允许
  return input.now - input.lastShownAt >= cooldown;
}
