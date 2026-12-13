import { afterEach, describe, expect, it } from "vitest";
import {
  getJournalAdapter,
  isRemoteJournal,
  localJournalAdapter,
  resetJournalAdapter,
  setJournalAdapter,
  type JournalAdapter,
} from "@/data/adapters";
import { listWorkouts } from "@/data/repositories";
import type { WorkoutLog } from "@/domain";

/**
 * M3-1 的验收点：**换实现只改工厂**。
 *
 * 这一组测试不去验「日志写得对不对」（那是 journal-edit / journal-body 那些文件的事），
 * 只验一件事：仓储出口（`@/data/repositories`）确实经过适配器，
 * 所以将来接 Supabase 时页面一行不用动。
 */

function stub(overrides: Partial<JournalAdapter>): JournalAdapter {
  return { ...localJournalAdapter, ...overrides };
}

const fakeLog: WorkoutLog = {
  id: "w-stub",
  date: "2026-11-27",
  sessionName: "适配器替身",
  durationMin: 30,
  note: null,
  sets: [],
  createdAt: "2026-11-27T09:00:00.000Z",
  updatedAt: "2026-11-27T09:00:00.000Z",
  revision: 1,
};

afterEach(() => {
  resetJournalAdapter();
});

describe("适配器工厂：一个入口决定数据从哪来", () => {
  it("默认实现是本地（localStorage）那一份", () => {
    // M5-2 起实现外面套了遥测代理，identity 不再等于 localJournalAdapter；
    // 判「本机模式」一律看 isRemoteJournal()（它读模块级布尔，不靠对象比较）。
    expect(isRemoteJournal()).toBe(false);
    expect(Object.keys(getJournalAdapter())).toHaveLength(37);
    expect(typeof getJournalAdapter().listWorkouts).toBe("function");
  });

  it("换掉实现后，仓储出口立刻跟着换（页面不用改）", async () => {
    setJournalAdapter(stub({ listWorkouts: async () => [fakeLog] }));
    expect(getJournalAdapter()).not.toBe(localJournalAdapter);

    const viaRepository = await listWorkouts();
    expect(viaRepository).toHaveLength(1);
    expect(viaRepository[0].id).toBe("w-stub");
  });

  it("写路径也走适配器，而不是直接落到 localStorage", async () => {
    let called = 0;
    setJournalAdapter(
      stub({
        createRoutine: async () => {
          called += 1;
          return {
            id: "r-stub",
            name: "替身计划",
            note: null,
            items: [],
            createdAt: "2026-11-27T09:00:00.000Z",
            updatedAt: "2026-11-27T09:00:00.000Z",
            revision: 1,
          };
        },
      }),
    );

    const { createRoutine } = await import("@/data/repositories");
    const created = await createRoutine({ name: "替身计划", items: [] });
    expect(called).toBe(1);
    expect(created.id).toBe("r-stub");
  });

  it("resetJournalAdapter 把实现换回本地（用例之间不串味）", () => {
    const custom = stub({ listWorkouts: async () => [] });
    setJournalAdapter(custom);
    resetJournalAdapter();
    expect(getJournalAdapter()).not.toBe(custom);
    expect(isRemoteJournal()).toBe(false);
    expect(Object.keys(getJournalAdapter())).toHaveLength(37);
  });
});

describe("契约完整性：本地实现不许漏方法", () => {
  const METHODS: (keyof JournalAdapter)[] = [
    "ensureSeeded",
    "getJournalStore",
    "listJournalLabels",
    "listWorkouts",
    "listWorkoutsPage",
    "listWorkoutDates",
    "listWorkoutHistory",
    "getWorkoutById",
    "createWorkout",
    "updateWorkout",
    "deleteWorkout",
    "restoreWorkout",
    "listExerciseRecords",
    "listExerciseSummary",
    "listBodyMetrics",
    "createBodyMetric",
    "updateBodyMetric",
    "deleteBodyMetric",
    "restoreBodyMetric",
    "listDietEntries",
    "listDietEntriesPage",
    "createDietEntry",
    "deleteDietEntry",
    "restoreDietEntry",
    "listRoutines",
    "getRoutineById",
    "createRoutine",
    "updateRoutine",
    "deleteRoutine",
    "restoreRoutine",
    "clearJournal",
    "previewJournalImport",
    "mergeJournalText",
    "importJournalText",
    "exportJournalText",
    "exportJournalCsv",
    "getLegacyBackupInfo",
  ];

  it("37 个方法一个不少，且都是函数", () => {
    expect(METHODS).toHaveLength(37);
    for (const name of METHODS) {
      expect(typeof localJournalAdapter[name], `本地实现缺 ${name}`).toBe("function");
    }
  });

  it("接口上没有多余的方法（实现与契约不漂移）", () => {
    expect(Object.keys(localJournalAdapter).sort()).toEqual([...METHODS].map(String).sort());
  });
});
