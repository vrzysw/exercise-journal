import { describe, expect, it } from "vitest";
import { describeMergeCounts, mergeJournalStores } from "@/data/storage/journal-transfer";
import type { BodyMetric, DietLogEntry, JournalStore, Routine, WorkoutLog } from "@/domain";

/**
 * 合并导入的单测（docs/17 #14）。
 *
 * 守的是「合并 vs 替换」那一句区别：合并**不会丢掉本机独有的记录**，
 * 而同 id 一律用文件里那份；两个计数（加进来 / 替换）要数对，
 * 因为它们会原样显示给用户看。
 */

function workout(id: string, sessionName: string): WorkoutLog {
  return {
    id,
    date: "2026-11-24",
    sessionName,
    durationMin: 45,
    note: null,
    sets: [{ exerciseId: "bench-press", reps: 8, weightKg: 60 }],
    createdAt: "2026-11-24T08:00:00.000Z",
    updatedAt: "2026-11-24T08:00:00.000Z",
    revision: 1,
  };
}

function diet(id: string): DietLogEntry {
  return { id, date: "2026-11-24", slot: "lunch", foodId: "f-chicken-breast", grams: 150, createdAt: "2026-11-24T12:00:00.000Z" };
}

function metric(id: string, weightKg: number): BodyMetric {
  return {
    id,
    date: "2026-11-24",
    weightKg,
    bodyFatPct: null,
    waistCm: null,
    note: null,
    createdAt: "2026-11-24T07:00:00.000Z",
    revision: 1,
  };
}

function routine(id: string, name: string): Routine {
  return {
    id,
    name,
    note: null,
    items: [{ exerciseId: "bench-press", targetSets: 3, targetReps: 8, note: null }],
    createdAt: "2026-11-24T08:00:00.000Z",
    updatedAt: "2026-11-24T08:00:00.000Z",
    revision: 1,
  };
}

function store(parts: Partial<JournalStore> = {}): JournalStore {
  return {
    version: 2,
    workouts: {},
    dietEntries: {},
    bodyMetrics: {},
    routines: {},
    ...parts,
  };
}

describe("mergeJournalStores", () => {
  it("本机独有的记录一条都不丢", () => {
    const existing = store({ workouts: { "w-keep": workout("w-keep", "本机那条") } });
    const incoming = store({ workouts: { "w-new": workout("w-new", "文件那条") } });

    const { store: merged, counts } = mergeJournalStores(existing, incoming);

    expect(Object.keys(merged.workouts).sort()).toEqual(["w-keep", "w-new"]);
    expect(merged.workouts["w-keep"].sessionName).toBe("本机那条");
    expect(counts.added.workouts).toBe(1);
    expect(counts.replaced.workouts).toBe(0);
  });

  it("同 id 用文件里那份，并记一次替换", () => {
    const existing = store({ workouts: { "w-1": workout("w-1", "旧的") } });
    const incoming = store({ workouts: { "w-1": workout("w-1", "文件里的") } });

    const { store: merged, counts } = mergeJournalStores(existing, incoming);

    expect(merged.workouts["w-1"].sessionName).toBe("文件里的");
    expect(counts.added.workouts).toBe(0);
    expect(counts.replaced.workouts).toBe(1);
  });

  it("四张表各算各的计数（不会把饮食算进训练）", () => {
    const existing = store({
      workouts: { "w-1": workout("w-1", "a") },
      dietEntries: { "d-1": diet("d-1") },
    });
    const incoming = store({
      workouts: { "w-2": workout("w-2", "b") },
      dietEntries: { "d-1": diet("d-1"), "d-2": diet("d-2") },
      bodyMetrics: { "m-1": metric("m-1", 77.9) },
      routines: { "r-1": routine("r-1", "周一 · 上肢") },
    });

    const { counts } = mergeJournalStores(existing, incoming);

    expect(counts.added).toEqual({ workouts: 1, dietEntries: 1, bodyMetrics: 1, routines: 1 });
    expect(counts.replaced).toEqual({ workouts: 0, dietEntries: 1, bodyMetrics: 0, routines: 0 });
  });

  it("文件是空的：什么都不变，计数全 0", () => {
    const existing = store({ workouts: { "w-1": workout("w-1", "留着") } });

    const { store: merged, counts } = mergeJournalStores(existing, store());

    expect(Object.keys(merged.workouts)).toEqual(["w-1"]);
    expect(merged.version).toBe(2);
    expect(counts.added.workouts + counts.replaced.workouts).toBe(0);
  });

  it("不改动传进来的两份（纯函数，不许就地改）", () => {
    const existing = store({ workouts: { "w-1": workout("w-1", "旧") } });
    const incoming = store({ workouts: { "w-1": workout("w-1", "新") } });

    mergeJournalStores(existing, incoming);

    expect(existing.workouts["w-1"].sessionName).toBe("旧");
    expect(incoming.workouts["w-1"].sessionName).toBe("新");
  });
});

describe("describeMergeCounts", () => {
  it("两种计数都说出来", () => {
    const text = describeMergeCounts({
      added: { workouts: 2, dietEntries: 1, bodyMetrics: 0, routines: 0 },
      replaced: { workouts: 1, dietEntries: 0, bodyMetrics: 0, routines: 0 },
    });
    expect(text).toBe("加进来 3 条，替换了同号的 1 条。");
  });

  it("只有新增时不提替换", () => {
    const text = describeMergeCounts({
      added: { workouts: 1, dietEntries: 0, bodyMetrics: 0, routines: 0 },
      replaced: { workouts: 0, dietEntries: 0, bodyMetrics: 0, routines: 0 },
    });
    expect(text).toBe("加进来 1 条。");
  });

  it("一个都没合进来时说实话，而不是「加进来 0 条」", () => {
    const text = describeMergeCounts({
      added: { workouts: 0, dietEntries: 0, bodyMetrics: 0, routines: 0 },
      replaced: { workouts: 0, dietEntries: 0, bodyMetrics: 0, routines: 0 },
    });
    expect(text).toBe("文件里没有能合进来的记录。");
  });
});
