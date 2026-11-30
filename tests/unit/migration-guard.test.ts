import { describe, expect, it } from "vitest";

import { assessMigration, countTotal, describeCloud } from "@/features/journal/migration-guard";
import type { MigrationCounts } from "@/features/journal/migration-backup";

/**
 * 迁移前的云端判定（M3-5 后半）。
 *
 * 守的是「替换」这件事**不能悄悄发生**：云端非空必须进 replace 分支，
 * 读不到云端（调用方传 null 前会先判错）不许当成「云端是空的」。这里测的是纯判定，
 * 组件里的 fail-closed 由 `cloudError` 分支负责。
 */

const counts = (patch: Partial<MigrationCounts> = {}): MigrationCounts => ({
  workouts: 0,
  dietEntries: 0,
  bodyMetrics: 0,
  routines: 0,
  ...patch,
});

describe("countTotal", () => {
  it("四张表相加", () => {
    expect(countTotal(counts({ workouts: 2, dietEntries: 3, bodyMetrics: 1, routines: 4 }))).toBe(10);
  });

  it("全空是 0", () => {
    expect(countTotal(counts())).toBe(0);
  });
});

describe("assessMigration", () => {
  it("本机没东西 → nothing（卡片本来也不显示）", () => {
    expect(assessMigration(counts(), counts({ workouts: 5 }))).toMatchObject({
      kind: "nothing",
      localTotal: 0,
      cloudTotal: 5,
    });
  });

  it("云端是空的 → empty（一键搬，不覆盖任何东西）", () => {
    expect(assessMigration(counts({ workouts: 3 }), counts())).toMatchObject({
      kind: "empty",
      localTotal: 3,
      cloudTotal: 0,
    });
  });

  it("云端非空 → replace（必须二次确认）", () => {
    expect(assessMigration(counts({ workouts: 3 }), counts({ workouts: 1, bodyMetrics: 2 }))).toMatchObject({
      kind: "replace",
      localTotal: 3,
      cloudTotal: 3,
    });
  });

  it("云端只有计划也算非空（计划也会被清掉）", () => {
    expect(assessMigration(counts({ routines: 1 }), counts({ routines: 2 })).kind).toBe("replace");
  });

  it("本机只有体重、云端只有饮食，同样走 replace", () => {
    expect(assessMigration(counts({ bodyMetrics: 1 }), counts({ dietEntries: 1 })).kind).toBe("replace");
  });

  it("本机空 + 云端空 → nothing（不是 empty）", () => {
    expect(assessMigration(counts(), counts()).kind).toBe("nothing");
  });
});

describe("describeCloud", () => {
  it("四个数都写出来（包括 0），一眼能核对", () => {
    expect(describeCloud(counts({ workouts: 2, routines: 1 }))).toBe(
      "训练 2 · 饮食 0 · 体重 0 · 计划 1",
    );
  });
});
