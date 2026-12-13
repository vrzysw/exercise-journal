import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resetJournalAdapter, isRemoteJournal, useLocalJournal, useRemoteJournal } from "@/data/adapters";
import { withTelemetry, spanKindForMethod } from "@/data/adapters/telemetry-proxy";
import { resetTelemetry, setTelemetryEnabled, snapshotTelemetry } from "@/lib/telemetry";
import { TransportFailure } from "@/data/sync/transport-error";
import type { JournalAdapter } from "@/data/adapters/journal-adapter";

function stubAdapter(overrides: Partial<JournalAdapter> = {}): JournalAdapter {
  const base = {
    ensureSeeded: async () => undefined,
    getJournalStore: async () => ({ workouts: [], bodyMetrics: [], dietEntries: [], routines: [] }),
    listJournalLabels: async () => ({ workouts: [], bodyMetrics: [], dietEntries: [], routines: [] }),
    listWorkouts: async () => [{ id: "w1" }],
    listWorkoutsPage: async () => [{ id: "w1" }],
    listWorkoutDates: async () => [{ date: "2026-01-01", demo: false }],
    listWorkoutHistory: async () => [],
    listExerciseRecords: async () => [],
    listExerciseSummary: async () => [],
    getWorkoutById: async () => ({ id: "w1" }),
    createWorkout: async () => ({ id: "w1" }),
    updateWorkout: async () => ({ id: "w1" }),
    deleteWorkout: async () => true,
    restoreWorkout: async () => "ok",
    listBodyMetrics: async () => [],
    createBodyMetric: async () => ({ id: "b1" }),
    updateBodyMetric: async () => ({ id: "b1" }),
    deleteBodyMetric: async () => true,
    restoreBodyMetric: async () => "ok",
    listDietEntries: async () => [],
    listDietEntriesPage: async () => [],
    createDietEntry: async () => ({ id: "d1" }),
    deleteDietEntry: async () => true,
    restoreDietEntry: async () => "ok",
    listRoutines: async () => [],
    getRoutineById: async () => ({ id: "r1" }),
    createRoutine: async () => ({ id: "r1" }),
    updateRoutine: async () => ({ id: "r1" }),
    deleteRoutine: async () => true,
    restoreRoutine: async () => "ok",
    clearJournal: async () => undefined,
    previewJournalImport: async () => ({ ok: true }),
    mergeJournalText: async () => ({ ok: true }),
    importJournalText: async () => ({ ok: true }),
    exportJournalText: async () => "{}",
    exportJournalCsv: async () => "a,b",
    getLegacyBackupInfo: async () => null,
    ...overrides,
  };
  return base as unknown as JournalAdapter;
}

beforeEach(() => {
  resetTelemetry();
  setTelemetryEnabled(true);
  resetJournalAdapter();
});

afterEach(() => {
  resetJournalAdapter();
  resetTelemetry();
  setTelemetryEnabled(true);
});

describe("适配器遥测代理", () => {
  it("代理后每个方法仍返回原值（37 个方法逐个过）", async () => {
    const inner = stubAdapter();
    const proxied = withTelemetry(inner, "remote");
    const names = Object.keys(inner) as (keyof JournalAdapter)[];

    expect(names).toHaveLength(37);
    for (const name of names) {
      const expected = await (inner[name] as () => Promise<unknown>)();
      const actual = await (proxied[name] as () => Promise<unknown>)();
      expect(actual, String(name)).toEqual(expected);
    }
  });

  it("方法名决定 span 类型：list/get → read，create/clear/import → write，ensureSeeded → ui", () => {
    expect(spanKindForMethod("listWorkouts")).toBe("read");
    expect(spanKindForMethod("getWorkoutById")).toBe("read");
    expect(spanKindForMethod("exportJournalCsv")).toBe("read");
    expect(spanKindForMethod("createWorkout")).toBe("write");
    expect(spanKindForMethod("clearJournal")).toBe("write");
    expect(spanKindForMethod("importJournalText")).toBe("write");
    expect(spanKindForMethod("ensureSeeded")).toBe("ui");
  });

  it("每条调用记一条 `impl.method` 的 span，列表带 rows", async () => {
    const proxied = withTelemetry(stubAdapter(), "remote");
    await proxied.listWorkouts();
    await proxied.clearJournal();

    const spans = snapshotTelemetry().spans;
    expect(spans[0]).toMatchObject({ kind: "read", label: "remote.listWorkouts", ok: true, rows: 1 });
    expect(spans[1]).toMatchObject({ kind: "write", label: "remote.clearJournal", ok: true });
  });

  it("错误保型：TransportFailure 原样抛回，离线队列才认得出断网", async () => {
    const failure = new TransportFailure("网络断了");
    const proxied = withTelemetry(
      stubAdapter({ createWorkout: async () => Promise.reject(failure) }),
      "remote",
    );

    await expect((proxied.createWorkout as () => Promise<unknown>)()).rejects.toBe(failure);
    await expect((proxied.createWorkout as () => Promise<unknown>)()).rejects.toBeInstanceOf(TransportFailure);
  });

  it("非函数字段原样透传", () => {
    const inner = stubAdapter() as JournalAdapter & { version: number };
    inner.version = 2;
    const proxied = withTelemetry(inner, "local") as JournalAdapter & { version: number };
    expect(proxied.version).toBe(2);
  });

  it("isRemoteJournal 不再依赖对象 identity：代理后仍能正确判断", () => {
    expect(isRemoteJournal()).toBe(false);

    const fakeClient = {} as Parameters<typeof useRemoteJournal>[0];
    useRemoteJournal(fakeClient);
    expect(isRemoteJournal()).toBe(true);

    useLocalJournal();
    expect(isRemoteJournal()).toBe(false);

    useRemoteJournal(fakeClient);
    resetJournalAdapter();
    expect(isRemoteJournal()).toBe(false);
  });
});
