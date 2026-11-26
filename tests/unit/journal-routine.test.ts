import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createRoutine,
  deleteRoutine,
  getRoutineById,
  listRoutines,
  restoreRoutine,
  routineToSetDrafts,
  updateRoutine,
} from "@/data/repositories/journal";

/**
 * M2-4：训练计划的回归。
 *
 * 钉的是四件事：
 *   1. 「一个动作一行」这条规矩由数据层守（重复动作会让摊平顺序变成猜的）；
 *   2. 摊平组次的顺序 = 计划里的行序 × 每组 targetSets，次数取 targetReps；
 *   3. 改计划必须 +1 版本号，删了能撤销且 id / createdAt 不变；
 *   4. 冲突判定只看内容：同一毫秒改两遍不该误判成 conflict。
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

const BENCH = "x-bench-press";
const ROW = "x-barbell-row";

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

const base = {
  name: "周一 · 上肢推",
  note: "8 周计划",
  items: [
    { exerciseId: BENCH, targetSets: 4, targetReps: 8 },
    { exerciseId: ROW, targetSets: 3, targetReps: 10, note: "最后一组递减" },
  ],
};

describe("createRoutine：计划是模板，只存目标组次", () => {
  it("存下来能被原样读回，id 以 r- 开头、版本号从 1 开始", async () => {
    const routine = await createRoutine(base);
    expect(routine.id.startsWith("r-")).toBe(true);
    expect(routine.revision).toBe(1);
    expect(routine.items).toHaveLength(2);

    const back = await getRoutineById(routine.id);
    expect(back).toEqual(routine);
  });

  it("item 的备注会去掉首尾空格；空备注存成 null", async () => {
    const routine = await createRoutine({
      ...base,
      items: [
        { exerciseId: BENCH, targetSets: 3, targetReps: 8, note: "  递减  " },
        { exerciseId: ROW, targetSets: 3, targetReps: 10, note: "   " },
      ],
    });
    expect(routine.items[0].note).toBe("递减");
    expect(routine.items[1].note).toBeNull();
  });

  it("同一个动作写两行会被拦住（摊平顺序就靠行序）", async () => {
    await expect(
      createRoutine({
        ...base,
        items: [
          { exerciseId: BENCH, targetSets: 3, targetReps: 8 },
          { exerciseId: BENCH, targetSets: 2, targetReps: 6 },
        ],
      }),
    ).rejects.toThrow(/重复/);
  });

  it("空计划、非法组次、动作不在库里都会被拒", async () => {
    await expect(createRoutine({ name: "空的", items: [] })).rejects.toThrow(/至少要有一个动作/);
    await expect(
      createRoutine({ name: "x", items: [{ exerciseId: BENCH, targetSets: 0, targetReps: 8 }] }),
    ).rejects.toThrow(/目标组数/);
    await expect(
      createRoutine({ name: "x", items: [{ exerciseId: BENCH, targetSets: 3, targetReps: 0 }] }),
    ).rejects.toThrow(/目标次数/);
    await expect(
      createRoutine({ name: "x", items: [{ exerciseId: "x-不存在", targetSets: 3, targetReps: 8 }] }),
    ).rejects.toThrow(/不在动作库/);
    expect(await listRoutines()).toHaveLength(0);
  });
});

describe("routineToSetDrafts：摊平成一行一组", () => {
  it("按行序 × 组数展开，次数取每组目标，重量不带过来", async () => {
    const routine = await createRoutine(base);
    const drafts = routineToSetDrafts(routine);

    expect(drafts).toHaveLength(7); // 4 + 3
    expect(drafts.slice(0, 4).every((d) => d.exerciseId === BENCH && d.reps === 8)).toBe(true);
    expect(drafts.slice(4).every((d) => d.exerciseId === ROW && d.reps === 10)).toBe(true);
    expect(Object.keys(drafts[0])).toEqual(["exerciseId", "reps"]);
  });
});

describe("updateRoutine / deleteRoutine / restoreRoutine", () => {
  it("改一次：内容变了、版本号 +1、id 与 createdAt 不变", async () => {
    const routine = await createRoutine(base);
    const next = await updateRoutine(routine.id, {
      name: "周一 · 上肢推（加量）",
      note: routine.note,
      items: [{ exerciseId: BENCH, targetSets: 5, targetReps: 8 }],
    });

    expect(next?.revision).toBe(2);
    expect(next?.id).toBe(routine.id);
    expect(next?.createdAt).toBe(routine.createdAt);
    expect(next?.items).toHaveLength(1);
    expect(next?.items[0].targetSets).toBe(5);
  });

  it("改不存在的计划返回 null，不凭空造一条", async () => {
    expect(await updateRoutine("r-nope", base)).toBeNull();
    expect(await listRoutines()).toHaveLength(0);
  });

  it("删了再撤销：原样回来，版本号不倒退", async () => {
    const routine = await createRoutine(base);
    expect(await deleteRoutine(routine.id)).toBe(true);
    expect(await getRoutineById(routine.id)).toBeNull();

    expect(await restoreRoutine(routine)).toBe("restored");
    expect(await getRoutineById(routine.id)).toEqual(routine);
    // 再撤销一次是幂等的
    expect(await restoreRoutine(routine)).toBe("restored");
  });

  it("同一份被别的标签页改过：撤销报 conflict，对方的版本活着", async () => {
    const routine = await createRoutine(base);
    await deleteRoutine(routine.id);

    if (!routine) throw new Error("unreachable");
    const edited = { ...routine, name: "别处改过的名字" };
    const store = JSON.parse(fake.getItem("exercise.journal.v2") ?? "{}");
    store.routines[routine.id] = edited;
    fake.setItem("exercise.journal.v2", JSON.stringify(store));

    expect(await restoreRoutine(routine)).toBe("conflict");
    expect((await getRoutineById(routine.id))?.name).toBe("别处改过的名字");
  });

  it("写不进去（配额满）：返回 failed，计划仍然不在", async () => {
    const routine = await createRoutine(base);
    await deleteRoutine(routine.id);
    fake.failWrite = true;
    expect(await restoreRoutine(routine)).toBe("failed");
    expect(await getRoutineById(routine.id)).toBeNull();
  });
});
