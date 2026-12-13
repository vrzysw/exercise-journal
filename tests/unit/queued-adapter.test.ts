import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { JournalAdapter } from "@/data/adapters/journal-adapter";
import { OFFLINE_EDIT_MESSAGE, OutboxRejectedError, isNetworkError, withOfflineQueue } from "@/data/sync/queued-adapter";
import { OUTBOX_STORAGE_KEY } from "@/data/sync/outbox-runner";
import { TransportFailure } from "@/data/sync/transport-error";
import type { OutboxState } from "@/data/sync/outbox";

/**
 * 写穿队列的包装层：断网时新增/删除/撤销入队并返回乐观结果，修改直接拒绝。
 * 这里不碰真适配器，用"会抛错的最小替身"来定住行为。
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
    return [...this.map.keys()][index] ?? null;
  }

  get length(): number {
    return this.map.size;
  }
}

const NETWORK_ERROR = new TypeError("Failed to fetch");
const SERVER_ERROR = Object.assign(new Error("permission denied for table workouts"), { status: 403 });

function adapterThatThrows(error: unknown): JournalAdapter {
  const boom = async (): Promise<never> => {
    throw error;
  };
  return {
    ensureSeeded: boom,
    getJournalStore: boom,
    listJournalLabels: boom,
    listWorkouts: boom,
    listWorkoutsPage: boom,
    listWorkoutDates: boom,
    listWorkoutHistory: boom,
    getWorkoutById: boom,
    createWorkout: boom,
    updateWorkout: boom,
    deleteWorkout: boom,
    restoreWorkout: boom,
    listExerciseRecords: boom,
    listExerciseSummary: boom,
    listBodyMetrics: boom,
    createBodyMetric: boom,
    updateBodyMetric: boom,
    deleteBodyMetric: boom,
    restoreBodyMetric: boom,
    listDietEntries: boom,
    listDietEntriesPage: boom,
    createDietEntry: boom,
    deleteDietEntry: boom,
    restoreDietEntry: boom,
    listRoutines: boom,
    getRoutineById: boom,
    createRoutine: boom,
    updateRoutine: boom,
    deleteRoutine: boom,
    restoreRoutine: boom,
    clearJournal: boom,
    previewJournalImport: boom,
    mergeJournalText: boom,
    importJournalText: boom,
    exportJournalText: boom,
    exportJournalCsv: boom,
    getLegacyBackupInfo: boom,
  };
}

let fake: FakeStorage;

beforeEach(() => {
  fake = new FakeStorage();
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: fake as unknown as Storage,
  };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

function storedQueue(): OutboxState {
  const raw = fake.getItem(OUTBOX_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as OutboxState) : { operations: [] };
}

describe("isNetworkError：只认网络，不认服务端拒绝", () => {
  it("Failed to fetch / fetch failed / AbortError 算网络错误", () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new Error("TypeError: fetch failed"))).toBe(true);
    expect(isNetworkError({ name: "AbortError", message: "aborted" })).toBe(true);
    expect(isNetworkError({ status: 0, message: "x" })).toBe(true);
  });

  it("4xx/5xx 与编程错误都不算网络错误", () => {
    expect(isNetworkError(SERVER_ERROR)).toBe(false);
    expect(isNetworkError(new TypeError("input.sets is not iterable"))).toBe(false);
    expect(isNetworkError(null)).toBe(false);
  });

  it("空的 PostgREST 外壳也算网络错误（2026-11-29 真实断网演练的形状）", () => {
    // supabase-js 断网时交回的是这个：既没有 message 也没有 code
    expect(isNetworkError({ message: "", details: "", hint: "", code: "" })).toBe(true);
  });
});

describe("断网写：入队 + 乐观返回", () => {
  it("远程适配器抛的 TransportFailure 也会被认成断网并入队", async () => {
    // 模拟"远程适配器已经把空壳包装成 TransportFailure"之后的路径
    const queued = withOfflineQueue(adapterThatThrows(new TransportFailure("保存训练记录失败")), {
      now: () => "2026-11-29T10:00:00.000Z",
    });

    const log = await queued.createWorkout({
      date: "2026-11-29",
      sessionName: "断网演练",
      durationMin: 30,
      note: null,
      sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
    });

    expect(log.sessionName).toBe("断网演练");
    expect(storedQueue().operations).toHaveLength(1);
  });

  it("createWorkout 断网时返回一条完整记录，并排进队列", async () => {
    const queued = withOfflineQueue(adapterThatThrows(NETWORK_ERROR), {
      now: () => "2026-11-28T12:00:00.000Z",
      newId: () => "w-local1",
    });

    const log = await queued.createWorkout({
      date: "2026-11-28",
      sessionName: "  下肢蹲  ",
      durationMin: 60,
      note: null,
      sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
    });

    expect(log.id).toBe("w-local1");
    expect(log.sessionName).toBe("下肢蹲");
    expect(log.revision).toBe(1);
    expect(log.createdAt).toBe("2026-11-28T12:00:00.000Z");

    const queuedOps = storedQueue().operations;
    expect(queuedOps).toHaveLength(1);
    expect(queuedOps[0].kind).toBe("workout.create");
    expect(queuedOps[0].targetId).toBe("w-local1");
  });

  it("deleteWorkout 断网时返回 true 并排队", async () => {
    const queued = withOfflineQueue(adapterThatThrows(NETWORK_ERROR), {
      now: () => "2026-11-28T12:00:00.000Z",
    });
    await expect(queued.deleteWorkout("w-1")).resolves.toBe(true);
    expect(storedQueue().operations[0].kind).toBe("workout.delete");
  });

  it("restoreWorkout 断网时返回 restored 并排队（撤销不能因为断网就失败）", async () => {
    const queued = withOfflineQueue(adapterThatThrows(NETWORK_ERROR), {
      now: () => "2026-11-28T12:00:00.000Z",
    });
    const log = {
      id: "w-1",
      date: "2026-11-28",
      sessionName: "下肢蹲",
      durationMin: null,
      note: null,
      sets: [],
      createdAt: "2026-11-28T09:00:00.000Z",
      updatedAt: "2026-11-28T09:00:00.000Z",
      revision: 2,
    };
    await expect(queued.restoreWorkout(log as never)).resolves.toBe("restored");
    expect(storedQueue().operations[0].kind).toBe("workout.restore");
  });

  it("createDietEntry 断网时克数取整，且队列里存的是完整条目", async () => {
    const queued = withOfflineQueue(adapterThatThrows(NETWORK_ERROR), {
      now: () => "2026-11-28T12:00:00.000Z",
      newId: () => "d-1",
    });
    const entry = await queued.createDietEntry({
      date: "2026-11-28",
      slot: "lunch",
      foodId: "f-chicken-breast",
      grams: 127.6,
    });
    expect(entry.grams).toBe(128);
    const ops = storedQueue().operations;
    expect(ops[0].kind).toBe("diet.create");
    expect((ops[0].payload as { entry: { grams: number } }).entry.grams).toBe(128);
  });
});

describe("不该被吞掉的失败", () => {
  it("修改在断网时直接拒绝，不入队（离线拿不到 revision，排队会覆盖别人）", async () => {
    const queued = withOfflineQueue(adapterThatThrows(NETWORK_ERROR));
    await expect(
      queued.updateWorkout("w-1", {
        date: "2026-11-28",
        sessionName: "下肢蹲",
        durationMin: 45,
        note: null,
        sets: [],
      }),
    ).rejects.toThrow(OFFLINE_EDIT_MESSAGE);
    expect(storedQueue().operations).toHaveLength(0);
  });

  it("服务端拒绝（403）原样抛出，不入队——重放一百次也不会变好", async () => {
    const queued = withOfflineQueue(adapterThatThrows(SERVER_ERROR));
    await expect(
      queued.createWorkout({
        date: "2026-11-28",
        sessionName: "下肢蹲",
        durationMin: 45,
        note: null,
        sets: [],
      }),
    ).rejects.toThrow(/permission denied/);
    expect(storedQueue().operations).toHaveLength(0);
  });

  it("队列满了抛 OutboxRejectedError，而不是静默丢弃", async () => {
    const existing = Array.from({ length: 200 }, (_, index) => ({
      id: `op-${index}`,
      kind: "workout.delete" as const,
      targetId: `w-${index}`,
      payload: null,
      at: "2026-11-28T12:00:00.000Z",
      attempts: 0,
      nextAttemptAt: 0,
      lastError: null,
    }));
    fake.setItem(OUTBOX_STORAGE_KEY, JSON.stringify({ operations: existing }));

    const queued = withOfflineQueue(adapterThatThrows(NETWORK_ERROR));
    await expect(queued.deleteWorkout("w-new")).rejects.toBeInstanceOf(OutboxRejectedError);
    expect(storedQueue().operations).toHaveLength(200);
  });
});

describe("读路径不包", () => {
  it("listWorkouts 失败直接抛，不返回空数组（空数组会让人以为记录没了）", async () => {
    const queued = withOfflineQueue(adapterThatThrows(NETWORK_ERROR));
    await expect(queued.listWorkouts()).rejects.toThrow(/Failed to fetch/);
  });
});
