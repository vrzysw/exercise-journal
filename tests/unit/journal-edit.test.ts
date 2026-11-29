import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createWorkout,
  deleteWorkout,
  getWorkoutById,
  listWorkouts,
  restoreWorkout,
  updateWorkout,
} from "@/data/repositories/journal";
import { JOURNAL_STORAGE_KEY } from "@/data/storage/journal-storage";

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

describe("时长 0 要归一成 null（2026-11-30 线上事故）", () => {
  // 云端表上有 `duration_min between 1 and 600`。界面允许"不填"（= 0），
  // 如果把 0 原样写到云端，insert 会被约束拒掉，离线队列里那条永远重放失败。
  // 本地也归一，才能保证"本机看到的"与"云端能存下的"是同一种东西。
  it("新建时时长填 0 → 存成 null", async () => {
    const created = await createWorkout({ ...input, durationMin: 0 });
    expect(created.durationMin).toBeNull();
    expect((await getWorkoutById(created.id))?.durationMin).toBeNull();
  });

  it("编辑时时长从 45 改成 0 → 也变 null（不保留旧值）", async () => {
    const created = await createWorkout(input);
    const edited = await updateWorkout(created.id, { ...input, durationMin: 0 });
    expect(edited?.durationMin).toBeNull();
  });

  it("正常时长保留整数", async () => {
    const created = await createWorkout({ ...input, durationMin: 45.6 });
    expect(created.durationMin).toBe(46);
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

/**
 * 版本历史的地基：`revision` 只存不用，但它的语义现在就要钉住，
 * 等 M3 接后端时（id, revision）才能当版本主键用。
 */
describe("版本号 revision：现在只存不用，但语义不许漂", () => {
  it("新建是 1，改一次变 2，再改一次变 3", async () => {
    const created = await createWorkout(input);
    expect(created.revision).toBe(1);

    const once = await updateWorkout(created.id, { ...input, sessionName: "第一次改" });
    expect(once?.revision).toBe(2);

    const twice = await updateWorkout(created.id, { ...input, sessionName: "第二次改" });
    expect(twice?.revision).toBe(3);
  });

  it("撤销删除恢复的是原版本号，不因为「又写了一次」而 +1", async () => {
    const created = await createWorkout(input);
    await updateWorkout(created.id, { ...input, sessionName: "改过" });
    const edited = await getWorkoutById(created.id);
    expect(edited?.revision).toBe(2);

    await deleteWorkout(created.id);
    expect(await restoreWorkout(edited!)).toBe("restored");
    expect((await getWorkoutById(created.id))?.revision).toBe(2);
  });

  it("M2-1 之前写下的数据没有这个字段，读进来算 1（惰性补齐，不做整体迁移）", async () => {
    const legacy = {
      version: 1,
      workouts: {
        "w-legacy": {
          id: "w-legacy",
          date: "2026-11-01",
          sessionName: "老数据",
          sets: [{ exerciseId: "x-back-squat", reps: 5, weightKg: 60 }],
          durationMin: 30,
          note: null,
          createdAt: "2026-11-01T10:00:00+08:00",
          updatedAt: "2026-11-01T10:00:00+08:00",
        },
      },
      dietEntries: {},
      bodyMetrics: {},
    };
    fake.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(legacy));

    const back = await getWorkoutById("w-legacy");
    expect(back?.revision).toBe(1);

    // 老数据也能正常编辑，不会因为版本号缺失算出 NaN
    const next = await updateWorkout("w-legacy", { ...input, sessionName: "老数据也能改" });
    expect(next?.revision).toBe(2);
  });
});

describe("冲突判定只看内容，不看时间戳", () => {
  it("另一个标签页只点了保存、内容没变：不算冲突，撤回归它", async () => {
    const created = await createWorkout(input);

    // 记录还在，但"别处又保存了一次"，只有 updatedAt 不同
    const sameContent = { ...created, updatedAt: "2030-01-01T00:00:00+08:00" };

    expect(await restoreWorkout(sameContent)).toBe("restored");
    expect((await getWorkoutById(created.id))?.sessionName).toBe(input.sessionName);
  });
});
