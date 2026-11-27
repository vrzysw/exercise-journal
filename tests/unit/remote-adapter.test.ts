import { describe, expect, it } from "vitest";
import {
  REMOTE_NOT_WIRED_MESSAGE,
  remoteJournalAdapter,
} from "@/data/adapters/remote-journal-adapter";
import { localJournalAdapter } from "@/data/adapters/local-journal-adapter";

/**
 * M3-2：远程适配器骨架的守门测试。
 *
 * 两条底线：
 * 1. 契约有多少方法，骨架就得有多少方法——少一个，M3-3 接线时会「编译报错」
 *    或更糟：「页面调用时才发现 undefined 不是函数」；
 * 2. 每个方法都必须抛错，**不能返回空数组或 null**。
 *    空数组在界面上表现为「数据全没了」，用户会以为记录丢失；抛错至少会显示出来。
 */

const METHODS = [
  "ensureSeeded",
  "getJournalStore",
  "listWorkouts",
  "getWorkoutById",
  "createWorkout",
  "updateWorkout",
  "deleteWorkout",
  "restoreWorkout",
  "listBodyMetrics",
  "createBodyMetric",
  "updateBodyMetric",
  "deleteBodyMetric",
  "restoreBodyMetric",
  "listDietEntries",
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
  "importJournalText",
  "exportJournalText",
  "exportJournalCsv",
  "getLegacyBackupInfo",
] as const;

describe("远程适配器骨架", () => {
  it("方法清单与本地适配器完全一致（29 个）", () => {
    expect(METHODS).toHaveLength(29);
    expect(Object.keys(remoteJournalAdapter).sort()).toEqual([...METHODS].sort());
    expect(Object.keys(localJournalAdapter).sort()).toEqual([...METHODS].sort());
  });

  it("每个方法都是函数，且调用会抛「还没接线」", async () => {
    for (const method of METHODS) {
      const call = remoteJournalAdapter as unknown as Record<string, () => Promise<unknown>>;
      expect(typeof call[method]).toBe("function");
      await expect(call[method](), `${method} 应该抛错而不是静默返回`).rejects.toThrow(
        REMOTE_NOT_WIRED_MESSAGE,
      );
    }
  });

  it("报错里带方法名，出问题能一眼看出断在哪", async () => {
    await expect(remoteJournalAdapter.listWorkouts()).rejects.toThrow(/listWorkouts/);
  });
});
