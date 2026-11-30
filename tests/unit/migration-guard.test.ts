import { describe, expect, it } from "vitest";

import {
  assessMigration,
  countTotal,
  describeCloud,
  describeStoreDiff,
  diffStores,
  idsOfLists,
  idsOfStore,
  lostLabels,
  type IdBag,
} from "@/features/journal/migration-guard";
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

const bag = (patch: Partial<IdBag> = {}): IdBag => ({
  workouts: [],
  dietEntries: [],
  bodyMetrics: [],
  routines: [],
  ...patch,
});

describe("diffStores（逐条对 id）", () => {
  it("两边完全一样 → 全是重复，没有新增也没有损失", () => {
    const diff = diffStores(bag({ workouts: ["w-1", "w-2"] }), bag({ workouts: ["w-1", "w-2"] }));
    expect(diff).toEqual({
      existingTotal: 2,
      incomingTotal: 2,
      repeated: 2,
      incomingOnly: 0,
      existingOnly: 0,
    });
  });

  it("完全不相交 → 旧的全会没掉，新的全是新增", () => {
    const diff = diffStores(bag({ workouts: ["w-1"] }), bag({ workouts: ["w-9", "w-8"] }));
    expect(diff).toEqual({
      existingTotal: 1,
      incomingTotal: 2,
      repeated: 0,
      incomingOnly: 2,
      existingOnly: 1,
    });
  });

  it("部分重叠 → 三个数各自算清（重复 1 / 新增 1 / 丢 1）", () => {
    const diff = diffStores(
      bag({ workouts: ["w-keep", "w-gone"] }),
      bag({ workouts: ["w-keep", "w-new"] }),
    );
    expect(diff).toEqual({
      existingTotal: 2,
      incomingTotal: 2,
      repeated: 1,
      incomingOnly: 1,
      existingOnly: 1,
    });
  });

  it("跨表同号不算重复（训练 1 与饮食 1 是两条不同的记录）", () => {
    const diff = diffStores(bag({ workouts: ["1"] }), bag({ dietEntries: ["1"] }));
    expect(diff.repeated).toBe(0);
    expect(diff.existingOnly).toBe(1);
    expect(diff.incomingOnly).toBe(1);
  });

  it("同一个包里重复的 id 只算一条（不然条数会虚高）", () => {
    const diff = diffStores(bag(), bag({ workouts: ["w-1", "w-1", "w-2"] }));
    expect(diff.incomingTotal).toBe(2);
  });

  it("四张表合起来数，不是只算训练", () => {
    const diff = diffStores(
      bag({ workouts: ["w-1"], dietEntries: ["d-1"], bodyMetrics: ["b-1"], routines: ["r-1"] }),
      bag({ routines: ["r-1"] }),
    );
    expect(diff.existingTotal).toBe(4);
    expect(diff.repeated).toBe(1);
    expect(diff.existingOnly).toBe(3);
  });
});

describe("idsOfStore / idsOfLists", () => {
  it("本机的 Record 用键当 id", () => {
    const ids = idsOfStore({
      workouts: { "w-1": {}, "w-2": {} },
      dietEntries: { "d-1": {} },
      bodyMetrics: {},
      routines: {},
    });
    expect(ids.workouts).toEqual(["w-1", "w-2"]);
    expect(ids.dietEntries).toEqual(["d-1"]);
    expect(ids.routines).toEqual([]);
  });

  it("云端的数组用元素里的 id", () => {
    const ids = idsOfLists({
      workouts: [{ id: "w-1" }],
      dietEntries: [],
      bodyMetrics: [{ id: "b-1" }],
      routines: [],
    });
    expect(ids).toEqual({ workouts: ["w-1"], dietEntries: [], bodyMetrics: ["b-1"], routines: [] });
  });
});

describe("lostLabels（会没掉的是哪几条）", () => {
  const labeled = {
    workouts: [
      { id: "w-keep", date: "2026-11-24", sessionName: "下肢 · 蹲" },
      { id: "w-gone", date: "2026-11-20", sessionName: "上肢 · 推" },
    ],
    bodyMetrics: [{ id: "b-gone", date: "2026-11-18" }],
    dietEntries: [{ id: "d-gone", date: "2026-11-17" }],
    routines: [{ id: "r-keep", name: "周一 · 上肢推" }],
  };

  it("只列会没掉的那几条，且带上能认出它的信息", () => {
    const labels = lostLabels(labeled, bag({ workouts: ["w-keep"], routines: ["r-keep"] }));
    expect(labels).toEqual(["训练 2026-11-20 · 上肢 · 推", "体重 2026-11-18", "饮食 2026-11-17"]);
  });

  it("一条都不丢时返回空数组（界面据此不显示「看会没掉的那几条」）", () => {
    const all = bag({ workouts: ["w-keep", "w-gone"], bodyMetrics: ["b-gone"], dietEntries: ["d-gone"], routines: ["r-keep"] });
    expect(lostLabels(labeled, all)).toEqual([]);
  });

  it("只给前 limit 条，免得把几百条全铺出来", () => {
    const many = {
      workouts: Array.from({ length: 9 }, (_, i) => ({ id: `w-${i}`, date: "2026-11-01", sessionName: `第 ${i} 次` })),
      bodyMetrics: [],
      dietEntries: [],
      routines: [],
    };
    expect(lostLabels(many, bag(), 5)).toHaveLength(5);
  });
});

describe("describeStoreDiff", () => {
  it("有损失时才说「会没掉」", () => {
    const lost = describeStoreDiff(
      diffStores(bag({ workouts: ["a"] }), bag({ workouts: ["b"] })),
    );
    expect(lost).toContain("会没掉");
  });

  it("没有损失时不许出现「会没掉」吓人", () => {
    const safe = describeStoreDiff({
      existingTotal: 2,
      incomingTotal: 3,
      repeated: 2,
      incomingOnly: 1,
      existingOnly: 0,
    });
    expect(safe).not.toContain("会没掉");
    expect(safe).toContain("只在新的那份里有 1 条");
  });
});
