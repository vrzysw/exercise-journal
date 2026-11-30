import type { JournalStore } from "@/domain";
import { serializeJournal } from "@/data/storage/journal-transfer";

/**
 * 迁移前的本地备份（M3-5 的一半）。
 *
 * 施工图要求「迁移前自动导出备份」，而不是「本机这份还在，你可以自己导」——
 * 两句话的差别在于**出事时有没有那份文件**：搬上去的过程会走
 * `importJournalText`（先清后写），万一云端拒绝到一半、或用户点完就关了页面，
 * 「本机还在」只在他没清缓存时成立。
 *
 * 这里只做纯计算，不碰 DOM / localStorage：
 *   · 报表口径的 `counts` 与导出的文件同源（`serializeJournal` 内部自己数），
 *     这里再数一遍是为了给界面写「备份里有什么」，不是第二套真相；
 *   · 演示数据（`demo-` 前缀）不进备份：它们不属于用户，搬也不搬、备份也不必带。
 */

export interface MigrationCounts {
  workouts: number;
  dietEntries: number;
  bodyMetrics: number;
  routines: number;
}

export interface MigrationBackup {
  /** 建议的文件名：带日期，用户下次分得清哪份是迁移前 */
  fileName: string;
  /** 与 `/journal/data` 的「下载 journal.json」同一种文件格式，可被导入读回 */
  text: string;
  counts: MigrationCounts;
  total: number;
}

const isDemoId = (id: string): boolean => id.startsWith("demo-");

const withoutDemo = <T>(records: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(records).filter(([id]) => !isDemoId(id)));

/** 去掉示例数据后的日志：迁到云端的是「他的记录」，不是全站样板 */
export function withoutDemoRecords(store: JournalStore): JournalStore {
  return {
    ...store,
    workouts: withoutDemo(store.workouts),
    dietEntries: withoutDemo(store.dietEntries),
    bodyMetrics: withoutDemo(store.bodyMetrics),
    routines: withoutDemo(store.routines),
  };
}

export function countJournal(store: JournalStore): MigrationCounts {
  return {
    workouts: Object.keys(store.workouts).length,
    dietEntries: Object.keys(store.dietEntries).length,
    bodyMetrics: Object.keys(store.bodyMetrics).length,
    routines: Object.keys(store.routines).length,
  };
}

/** 文件名用本地日期：用户是在自己的时区里想「今天搬的」 */
export function backupFileName(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `exercise-backup-before-migrate-${y}-${m}-${d}.json`;
}

/** 生成迁移前备份：纯函数，给单测与界面共用 */
export function buildMigrationBackup(store: JournalStore, now: Date): MigrationBackup {
  const movable = withoutDemoRecords(store);
  const counts = countJournal(movable);
  return {
    fileName: backupFileName(now),
    text: serializeJournal(movable, now.toISOString()),
    counts,
    total: counts.workouts + counts.dietEntries + counts.bodyMetrics + counts.routines,
  };
}
