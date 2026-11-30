import { describe, expect, it } from "vitest";

import { EMPTY_JOURNAL_STORE, type JournalStore } from "@/domain";
import { parseJournalFile } from "@/data/storage/journal-transfer";

import {
  backupFileName,
  buildMigrationBackup,
  countJournal,
  withoutDemoRecords,
} from "@/features/journal/migration-backup";

/**
 * 迁移前备份（M3-5）。
 *
 * 守三件事：
 *   1. 备份里**没有示例数据**（demo- 前缀），但有用户自己的每一条；
 *   2. 备份文件**能被本站的导入解析器原样读回**（否则这份备份等于写在纸上）；
 *   3. 文件名带本地日期，用户过几天还分得清哪份是迁移前的。
 */

const workout = (id: string, date = "2026-11-30") => ({
  id,
  date,
  sessionName: id,
  durationMin: null,
  note: null,
  sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
  createdAt: `${date}T01:00:00.000Z`,
  updatedAt: `${date}T01:00:00.000Z`,
  revision: 1,
});

const diet = (id: string, date = "2026-11-30") => ({
  id,
  date,
  slot: "lunch" as const,
  foodId: "food-chicken-breast-raw",
  grams: 150,
  createdAt: `${date}T01:00:00.000Z`,
  revision: 1,
});

const metric = (id: string, date = "2026-11-30", weightKg = 77.9) => ({
  id,
  date,
  weightKg,
  waistCm: null,
  bodyFatPct: null,
  note: null,
  createdAt: `${date}T01:00:00.000Z`,
  revision: 1,
});

const routine = (id: string) => ({
  id,
  name: "周一 · 上肢推",
  note: null,
  items: [{ exerciseId: "x-bench-press" as const, targetSets: 3, targetReps: 8, note: null }],
  createdAt: "2026-11-30T01:00:00.000Z",
  updatedAt: "2026-11-30T01:00:00.000Z",
  revision: 1,
});

const store = (patch: Partial<JournalStore> = {}): JournalStore => ({
  ...EMPTY_JOURNAL_STORE,
  ...patch,
});

describe("withoutDemoRecords", () => {
  const input = store({
    workouts: { "w-1": workout("w-1"), "demo-1": workout("demo-1") },
    dietEntries: { "d-1": diet("d-1"), "demo-2": diet("demo-2") },
    bodyMetrics: { "b-1": metric("b-1"), "demo-3": metric("demo-3", "2026-11-29", 78) },
    routines: { "demo-4": routine("demo-4") },
  });

  it("把四张表里的 demo- 前缀都剔掉，其余原样", () => {
    const out = withoutDemoRecords(input);
    expect(Object.keys(out.workouts)).toEqual(["w-1"]);
    expect(Object.keys(out.dietEntries)).toEqual(["d-1"]);
    expect(Object.keys(out.bodyMetrics)).toEqual(["b-1"]);
    expect(Object.keys(out.routines)).toEqual([]);
    // 不允许悄悄改版本号：备份文件要能被同一版解析器读回
    expect(out.version).toBe(EMPTY_JOURNAL_STORE.version);
  });

  it("不修改传入的对象（纯函数）", () => {
    withoutDemoRecords(input);
    expect(Object.keys(input.workouts)).toHaveLength(2);
  });
});

describe("countJournal", () => {
  it("四张表各数各的", () => {
    const counts = countJournal(
      store({ workouts: { "w-1": workout("w-1"), "w-2": workout("w-2") } }),
    );
    expect(counts).toEqual({ workouts: 2, dietEntries: 0, bodyMetrics: 0, routines: 0 });
  });
});

describe("backupFileName", () => {
  it("用本地日期并把月份、日补零", () => {
    expect(backupFileName(new Date(2026, 2, 5, 9, 30))).toBe(
      "exercise-backup-before-migrate-2026-03-05.json",
    );
  });

  it("十二月三十一日不会被截断", () => {
    expect(backupFileName(new Date(2026, 11, 31, 23, 59))).toBe(
      "exercise-backup-before-migrate-2026-12-31.json",
    );
  });
});

describe("buildMigrationBackup", () => {
  const now = new Date(2026, 10, 30, 9, 0);

  it("生成的文本能被 parseJournalFile 原样读回，且条数一致", () => {
    const input = store({
      workouts: { "w-1": workout("w-1"), "demo-1": workout("demo-1") },
      bodyMetrics: { "b-1": metric("b-1") },
    });

    const backup = buildMigrationBackup(input, now);
    expect(backup.fileName).toBe("exercise-backup-before-migrate-2026-11-30.json");
    expect(backup.counts).toEqual({ workouts: 1, dietEntries: 0, bodyMetrics: 1, routines: 0 });
    expect(backup.total).toBe(2);

    const parsed = parseJournalFile(backup.text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.counts).toEqual(backup.counts);
    expect(parsed.skipped).toEqual([]);
    // 备份里不许混进示例数据
    expect(Object.keys(parsed.store.workouts)).toEqual(["w-1"]);
  });

  it("「没填时长」的训练也算一条，不许被解析器当成坏数据丢掉", () => {
    const backup = buildMigrationBackup(store({ workouts: { "w-1": workout("w-1") } }), now);
    const parsed = parseJournalFile(backup.text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.skipped).toEqual([]);
    expect(parsed.counts.workouts).toBe(1);
  });

  it("空日志也生成一份合法文件（total 0，但能被解析）", () => {
    const backup = buildMigrationBackup(store(), now);
    expect(backup.total).toBe(0);
    expect(parseJournalFile(backup.text).ok).toBe(true);
  });
});
