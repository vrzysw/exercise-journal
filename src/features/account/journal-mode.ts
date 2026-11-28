import { isRemoteJournal } from "@/data/adapters";
import type { JournalStore } from "@/domain";

/** 「日志数据存在哪」的两种模式（M3-4） */
export type JournalMode = "local" | "remote";

/** 演示数据的 id 前缀：它们不该被搬到云端（换个人也该看到示例，而不是自己的假记录）。 */
const DEMO_PREFIX = "demo-";

export interface StoreCounts {
  workouts: number;
  dietEntries: number;
  bodyMetrics: number;
  routines: number;
}

const keep = <T>(record: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([id]) => !id.startsWith(DEMO_PREFIX)));

/** 去掉演示数据后的本机 store —— 迁移前用它，避免把示例记录搬上云。 */
export function withoutDemoRecords(store: JournalStore): JournalStore {
  return {
    ...store,
    workouts: keep(store.workouts),
    dietEntries: keep(store.dietEntries),
    bodyMetrics: keep(store.bodyMetrics),
    routines: keep(store.routines),
  };
}

/** 一份 store 里各有多少条（迁移卡片的「N 条」与迁移后的「已带入 N 条」都用它）。 */
export function countRecords(store: JournalStore): StoreCounts {
  return {
    workouts: Object.keys(store.workouts).length,
    dietEntries: Object.keys(store.dietEntries).length,
    bodyMetrics: Object.keys(store.bodyMetrics).length,
    routines: Object.keys(store.routines).length,
  };
}

/** 「N 条」到底是几条：四个数的总和，界面上只显示一个数字。 */
export function totalRecords(counts: StoreCounts): number {
  return counts.workouts + counts.dietEntries + counts.bodyMetrics + counts.routines;
}


/**
 * 一句话说明当前数据在哪。界面（账号位、数据页）直接用它，避免各处自己拼。
 *
 * 注意：单测不能 import `.tsx`（vitest 用 oxc，jsx 配置不生效），
 * 所以纯函数放在这个 `.ts` 文件里，组件那边再 re-export。
 */
export function describeJournalMode(mode: JournalMode, email: string | null): string {
  if (mode === "remote") return email ? `云端模式 · ${email}` : "云端模式";
  return isRemoteJournal() ? "云端模式" : "本机模式";
}
