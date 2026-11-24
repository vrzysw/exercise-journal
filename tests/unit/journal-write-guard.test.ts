import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorkout, getWorkoutById, ensureSeeded, listWorkouts } from "@/data/repositories/journal";

/**
 * M0-3 的核心回归：**写不进去不许装成功**。
 *
 * M0-3 之前 writeStore 静默吞掉失败，用户点「保存这次训练」会跳到一个空详情页，
 * 关掉浏览器后记录彻底消失，全程没有一句提示。这组测试盯的就是这个行为不再回来。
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

function installWindow(): void {
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: fake as unknown as Storage,
  };
}

function removeWindow(): void {
  delete (globalThis as unknown as { window?: unknown }).window;
}

const input = {
  date: "2026-11-24",
  sessionName: "M0-3 写保护测试",
  durationMin: 45,
  note: null,
  sets: [{ exerciseId: "back-squat", reps: 5, weightKg: 80 }],
};

beforeEach(() => {
  fake = new FakeStorage();
  installWindow();
});

afterEach(() => {
  removeWindow();
});

describe("日志写入：失败必须报错，不许静默丢数据", () => {
  it("正常写入：返回带 id 的记录，并且真的能读回来", async () => {
    const log = await createWorkout(input);
    expect(log.id).toMatch(/^w-[a-z0-9]+$/);
    const back = await getWorkoutById(log.id);
    expect(back?.sessionName).toBe(input.sessionName);
  });

  it("配额满：抛给用户的话里要说清「没能保存」和「怎么办」", async () => {
    fake.failWrite = true;
    await expect(createWorkout(input)).rejects.toThrow(/存储满了/);
    await expect(createWorkout(input)).rejects.toThrow(/没能保存/);
    // 失败之后 store 里不该留下半条记录
    expect(await listWorkouts()).toHaveLength(0);
  });

  it("浏览器不让存（无 localStorage）：抛「不让本站保存数据」，而不是装作成功", async () => {
    removeWindow();
    await expect(createWorkout(input)).rejects.toThrow(/不让本站保存数据/);
  });

  it("播种示例数据是后台行为：存不进去也不能把页面搞崩", async () => {
    fake.failWrite = true;
    await expect(ensureSeeded()).resolves.toBeUndefined();
  });
});
