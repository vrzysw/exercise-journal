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

/**
 * 两边的**条目级**对比（M3-5 缺口：只数总数分不清「同一批」还是「完全不同」）。
 *
 * 只比 id、不比内容：搬家/导入都是整条覆盖，id 一样就等于「这条会变成对方那份」，
 * 所以「重复」不代表一模一样——界面文案里不能说成「已同步」。
 */
export interface IdBag {
  workouts: readonly string[];
  dietEntries: readonly string[];
  bodyMetrics: readonly string[];
  routines: readonly string[];
}

/** 本机的形状是 `Record<id, T>`（键就是 id），云端适配器给的是数组 */
export function idsOfStore(store: {
  workouts: Record<string, unknown>;
  dietEntries: Record<string, unknown>;
  bodyMetrics: Record<string, unknown>;
  routines: Record<string, unknown>;
}): IdBag {
  return {
    workouts: Object.keys(store.workouts),
    dietEntries: Object.keys(store.dietEntries),
    bodyMetrics: Object.keys(store.bodyMetrics),
    routines: Object.keys(store.routines),
  };
}

export function idsOfLists(lists: {
  workouts: readonly { id: string }[];
  dietEntries: readonly { id: string }[];
  bodyMetrics: readonly { id: string }[];
  routines: readonly { id: string }[];
}): IdBag {
  return {
    workouts: lists.workouts.map((item) => item.id),
    dietEntries: lists.dietEntries.map((item) => item.id),
    bodyMetrics: lists.bodyMetrics.map((item) => item.id),
    routines: lists.routines.map((item) => item.id),
  };
}

export interface StoreDiff {
  /** 现有那边一共多少条 */
  existingTotal: number;
  /** 要写进去的那边一共多少条 */
  incomingTotal: number;
  /** id 两边都有（写进去会被覆盖成新的内容） */
  repeated: number;
  /** 只在要写进去的那边有（新增） */
  incomingOnly: number;
  /** 只在现有那边有（写进去之后会消失） */
  existingOnly: number;
}

const KINDS = ["workouts", "dietEntries", "bodyMetrics", "routines"] as const;

function keyed(kind: (typeof KINDS)[number], id: string): string {
  // 四张表的 id 理论上前缀就不同，但别赌：加类型前缀，避免 w-1 和 d-1 撞号
  return `${kind}:${id}`;
}

export function diffStores(existing: IdBag, incoming: IdBag): StoreDiff {
  const existingKeys = new Set<string>();
  const incomingKeys = new Set<string>();
  for (const kind of KINDS) {
    for (const id of existing[kind]) existingKeys.add(keyed(kind, id));
    for (const id of incoming[kind]) incomingKeys.add(keyed(kind, id));
  }
  let repeated = 0;
  let existingOnly = 0;
  for (const key of existingKeys) {
    if (incomingKeys.has(key)) repeated += 1;
    else existingOnly += 1;
  }
  return {
    existingTotal: existingKeys.size,
    incomingTotal: incomingKeys.size,
    repeated,
    incomingOnly: incomingKeys.size - repeated,
    existingOnly,
  };
}

/** 一句人话：说清「会被覆盖多少」「会多出多少」「会消失多少」 */
export function describeStoreDiff(diff: StoreDiff): string {
  const parts = [
    `两边重复 ${diff.repeated} 条（这些会被替换成新的那份）`,
    `只在新的那份里有 ${diff.incomingOnly} 条`,
  ];
  if (diff.existingOnly > 0) parts.push(`原来那 ${diff.existingOnly} 条会没掉`);
  return parts.join("；");
}

/**
 * 「会没掉的是哪几条」——只给前几条，够人认出「这是我上周练的那次」就行。
 *
 * 为什么要有：光说「会没掉 3 条」，人是没法判断该不该继续的；
 * 说「11 月 24 日 下肢 · 蹲」，一眼就知道这是不是自己要留的东西。
 */
export interface LabeledBag {
  workouts: readonly { id: string; date: string; sessionName: string }[];
  dietEntries: readonly { id: string; date: string }[];
  bodyMetrics: readonly { id: string; date: string }[];
  routines: readonly { id: string; name: string }[];
}

export function lostLabels(existing: LabeledBag, incoming: IdBag, limit = 5): string[] {
  const incomingKeys = new Set<string>();
  for (const kind of KINDS) {
    for (const id of incoming[kind]) incomingKeys.add(keyed(kind, id));
  }
  const out: string[] = [];
  const push = (label: string) => {
    if (out.length < limit) out.push(label);
  };
  for (const item of existing.workouts) {
    if (!incomingKeys.has(keyed("workouts", item.id))) push(`训练 ${item.date} · ${item.sessionName}`);
  }
  for (const item of existing.bodyMetrics) {
    if (!incomingKeys.has(keyed("bodyMetrics", item.id))) push(`体重 ${item.date}`);
  }
  for (const item of existing.dietEntries) {
    if (!incomingKeys.has(keyed("dietEntries", item.id))) push(`饮食 ${item.date}`);
  }
  for (const item of existing.routines) {
    if (!incomingKeys.has(keyed("routines", item.id))) push(`计划 ${item.name}`);
  }
  return out;
}
