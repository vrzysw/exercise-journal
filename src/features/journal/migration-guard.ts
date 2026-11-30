import type { MigrationCounts } from "./migration-backup";

/**
 * 迁移前的「云端现状」判定（M3-5 的后半）。
 *
 * 为什么要它：迁移走的是 `importJournalText`，而它是**先清后写**——
 * 也就是说「带到云端」不是加法，是**替换**。一台设备记过、换一台搬家，
 * 第二台搬的时候会把第一台的记录清掉。这件事必须让用户看见，不能悄悄发生。
 *
 * 三种情形：
 *   · `nothing`：本机没有可搬的（卡片本来也不显示）；
 *   · `empty`  ：云端是空的 → 一键搬，没有任何东西会被覆盖；
 *   · `replace`：云端已有 N 条 → 搬意味着**用本机这份替换掉它们**，
 *                必须走「二次确认」才能继续。
 *
 * 读不到云端现状时**不放行**（fail closed）：宁可让人等一次网络，
 * 也不能在不知道云端有什么的情况下清空它。
 */

export type MigrationCaseKind = "nothing" | "empty" | "replace";

export interface MigrationCase {
  kind: MigrationCaseKind;
  cloudTotal: number;
  localTotal: number;
}

export function countTotal(counts: MigrationCounts): number {
  return counts.workouts + counts.dietEntries + counts.bodyMetrics + counts.routines;
}

export function assessMigration(local: MigrationCounts, cloud: MigrationCounts): MigrationCase {
  const localTotal = countTotal(local);
  const cloudTotal = countTotal(cloud);
  if (localTotal === 0) return { kind: "nothing", cloudTotal, localTotal };
  return { kind: cloudTotal === 0 ? "empty" : "replace", cloudTotal, localTotal };
}

/** 一句人话，界面直接用；不拼接 HTML，纯文本 */
export function describeCloud(counts: MigrationCounts): string {
  return `训练 ${counts.workouts} · 饮食 ${counts.dietEntries} · 体重 ${counts.bodyMetrics} · 计划 ${counts.routines}`;
}
