import { beforeEach, describe, expect, it } from "vitest";

import { localJournalAdapter } from "@/data/adapters/local-journal-adapter";
import {
  createBodyMetric,
  createDietEntry,
  createRoutine,
  createWorkout,
} from "@/data/repositories/journal.local";

/**
 * docs/17 #35：迁移卡片的「轻量清单」。
 *
 * 这一层存在的理由是**线上流量**：云端每次探测原本要拉四张全量表
 * （训练还带所有组次），点开数据页就等于下载整本日志。清单只要「认得出是哪条」的字段。
 *
 * 本机实现挑字段不省流量（数据本来就在内存里），但契约必须一致——
 * 界面只认 `listJournalLabels()`，换实现不用改。
 */

class FakeStorage {
  private map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  get length(): number {
    return this.map.size;
  }
}

beforeEach(() => {
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: new FakeStorage() as unknown as Storage,
  };
});

describe("listJournalLabels（docs/17 #35）", () => {
  it("只给出 id 与人话标签，不带组次等重字段", async () => {
    const workout = await createWorkout({
      date: "2026-11-30",
      sessionName: "下肢 · 蹲",
      durationMin: 45,
      note: null,
      sets: [{ exerciseId: "x-bench-press", reps: 5, weightKg: 80, rpe: 8 }],
    });
    const metric = await createBodyMetric({
      date: "2026-11-29",
      weightKg: 77.9,
      waistCm: null,
      bodyFatPct: null,
      note: null,
    });
    const routine = await createRoutine({
      name: "周一 · 上肢推",
      note: null,
      items: [{ exerciseId: "x-bench-press", targetSets: 3, targetReps: 8, note: null }],
    });
    await createDietEntry({ date: "2026-11-30", slot: "lunch", foodId: "f-chicken-breast", grams: 150 });

    const labels = await localJournalAdapter.listJournalLabels();

    expect(labels.workouts).toHaveLength(1);
    expect(labels.workouts[0]).toEqual({
      id: workout.id,
      date: "2026-11-30",
      sessionName: "下肢 · 蹲",
    });
    // 关键：不许把 sets / createdAt 这类重字段带出来（否则等于又拉了一遍全量）
    expect(Object.keys(labels.workouts[0]).sort()).toEqual(["date", "id", "sessionName"]);

    expect(labels.bodyMetrics[0]).toEqual({ id: metric.id, date: "2026-11-29" });
    expect(labels.routines[0]).toEqual({ id: routine.id, name: "周一 · 上肢推" });
    expect(labels.dietEntries).toHaveLength(1);
    expect(Object.keys(labels.dietEntries[0]).sort()).toEqual(["date", "id"]);
  });

  it("空库时四张表都是空数组而不是 undefined", async () => {
    const labels = await localJournalAdapter.listJournalLabels();

    expect(labels).toEqual({ workouts: [], dietEntries: [], bodyMetrics: [], routines: [] });
  });
});
