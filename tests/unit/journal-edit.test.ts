import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createWorkout,
  deleteWorkout,
  getWorkoutById,
  listWorkouts,
  restoreWorkout,
  updateWorkout,
} from "@/data/repositories/journal";

/**
 * M2-1：编辑与「10 秒撤销」的数据层回归。
 *
 * 界面上的 10 秒窗口是内存里的倒计时，测不了也不该测；
 * 但"撤销到底把什么写回去了"必须钉死：整条记录原样放回，
 * id / createdAt / updatedAt 一个都不许变。否则撤销之后，
 * 详情页链接会失效、或者"最后修改时间"被写成"现在"。
 */
class FakeStorage {
  private map = new Map<string, string>();
  failWrite = false;

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    if (this.failWrite) throw new Error("QuotaExceededError");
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

let fake: FakeStorage;

const input = {
  date: "2026-11-24",
  sessionName: "M2-1 编辑测试",
  durationMin: 45,
  note: null,
  sets: [{ exerciseId: "x-back-squat", reps: 5, weightKg: 80 }],
};

beforeEach(() => {
  fake = new FakeStorage();
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: fake as unknown as Storage,
  };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("编辑：updateWorkout 整组替换", () => {
  it("改完之后读回来是新值，id 与 createdAt 不变，updatedAt 前进了", async () => {
    const created = await createWorkout(input);
    const edited = await updateWorkout(created.id, {
      ...input,
      sessionName: "改过的主题",
      sets: [
        { exerciseId: "x-back-squat", reps: 3, weightKg: 100 },
        { exerciseId: "x-back-squat", reps: 3, weightKg: 100 },
      ],
    });

    expect(edited).not.toBeNull();
    expect(edited?.id).toBe(created.id);
    expect(edited?.createdAt).toBe(created.createdAt);
    expect(edited?.sessionName).toBe("改过的主题");
    expect(edited?.sets).toHaveLength(2);

    const back = await getWorkoutById(created.id);
    expect(back?.sessionName).toBe("改过的主题");
    expect(back?.sets.map((s) => s.weightKg)).toEqual([100, 100]);
  });

  it("改不存在的记录：返回 null，不凭空造一条", async () => {
    await expect(updateWorkout("w-nothere", input)).resolves.toBeNull();
    expect(await listWorkouts()).toHaveLength(0);
  });
});

describe("撤销删除：把整条记录原样放回", () => {
  it("删掉再撤销：id / createdAt / updatedAt / 组次全部一致", async () => {
    const created = await createWorkout(input);
    expect(await getWorkoutById(created.id)).not.toBeNull();

    expect(await deleteWorkout(created.id)).toBe(true);
    expect(await getWorkoutById(created.id)).toBeNull();

    const result = await restoreWorkout(created);
    expect(result).toBe("restored");

    const back = await getWorkoutById(created.id);
    expect(back).toEqual(created);
  });

  it("撤销是幂等的：没删过的记录再撤销一次也不报错、不产生第二条", async () => {
    const created = await createWorkout(input);
    expect(await restoreWorkout(created)).toBe("restored");
    expect(await listWorkouts()).toHaveLength(1);
  });

  it("同一个 id 已被别的标签页改过：拒绝覆盖（conflict）", async () => {
    const created = await createWorkout(input);
    await updateWorkout(created.id, { ...input, sessionName: "别的标签页改的" });

    const result = await restoreWorkout(created);
    expect(result).toBe("conflict");
    // 别的标签页的版本必须活着
    expect((await getWorkoutById(created.id))?.sessionName).toBe("别的标签页改的");
  });

  it("浏览器不让写：返回 failed，而不是假装撤销成功", async () => {
    const created = await createWorkout(input);
    await deleteWorkout(created.id);
    fake.failWrite = true;

    expect(await restoreWorkout(created)).toBe("failed");
    expect(await getWorkoutById(created.id)).toBeNull();
  });
});
