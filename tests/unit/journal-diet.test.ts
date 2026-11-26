import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createDietEntry,
  deleteDietEntry,
  listDietEntries,
  restoreDietEntry,
} from "@/data/repositories/journal";
import { getFoodById, scaleMacros } from "@/data/repositories/nutrition";

/**
 * M2-2：饮食条目可写的回归。
 *
 * 钉的是三件容易「看起来对、其实错」的事：
 *   1. 克数四舍五入发生在写入那一刻（否则列表显示 127.6 g，合计却按 127.6 算）；
 *   2. 校验在数据层，不只是表单层（历史上表单校验被绕过一次就出过假数）；
 *   3. 撤销放回的是原条目，id / createdAt 不变 —— 否则"10 秒后悔"会变成"凭空多一条"。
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

const CHICKEN = "f-chicken-breast";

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

const base = { date: "2026-11-26", slot: "lunch" as const, foodId: CHICKEN, grams: 100 };

describe("createDietEntry：只存外键与克数", () => {
  it("记 100 g 鸡胸：读回来就是这条，id 以 d- 开头", async () => {
    const entry = await createDietEntry(base);
    expect(entry.id.startsWith("d-")).toBe(true);
    expect(entry.grams).toBe(100);
    expect(entry.createdAt).toBeTruthy();

    const back = await listDietEntries();
    expect(back).toHaveLength(1);
    expect(back[0]).toEqual(entry);
  });

  it("克数四舍五入到整数：127.6 → 128", async () => {
    const entry = await createDietEntry({ ...base, grams: 127.6 });
    expect(entry.grams).toBe(128);
  });

  it("不传宏量营养素：只有 grams 进库，营养值永远是 Food 派生的", async () => {
    const entry = await createDietEntry(base);
    expect(Object.keys(entry).sort()).toEqual(
      ["createdAt", "date", "foodId", "grams", "id", "slot"].sort(),
    );
  });
});

describe("createDietEntry：校验在数据层", () => {
  it("克数为 0 或负数直接拒绝", async () => {
    await expect(createDietEntry({ ...base, grams: 0 })).rejects.toThrow("克数必须是正数");
    await expect(createDietEntry({ ...base, grams: -5 })).rejects.toThrow("克数必须是正数");
    await expect(createDietEntry({ ...base, grams: Number.NaN })).rejects.toThrow(
      "克数必须是正数",
    );
    expect(await listDietEntries()).toHaveLength(0);
  });

  it("超过 5000 g 拒绝：多半是把「两」当成「克」了", async () => {
    await expect(createDietEntry({ ...base, grams: 5001 })).rejects.toThrow("5 kg 以上");
  });

  it("食物不在库里拒绝，不会留下指向空外键的孤儿条目", async () => {
    await expect(createDietEntry({ ...base, foodId: "f-nope" })).rejects.toThrow(
      "这种食物不在营养库里",
    );
    expect(await listDietEntries()).toHaveLength(0);
  });

  it("日期为空拒绝", async () => {
    await expect(createDietEntry({ ...base, date: "" })).rejects.toThrow("日期不能为空");
  });
});

describe("删除与撤销", () => {
  it("删掉之后不在列表里，再删同一条返回 false", async () => {
    const entry = await createDietEntry(base);
    expect(await deleteDietEntry(entry.id)).toBe(true);
    expect(await listDietEntries()).toHaveLength(0);
    expect(await deleteDietEntry(entry.id)).toBe(false);
  });

  it("撤销放回原条目：id 与 createdAt 一个都不变", async () => {
    const entry = await createDietEntry(base);
    await deleteDietEntry(entry.id);

    expect(await restoreDietEntry(entry)).toBe("restored");
    const back = await listDietEntries();
    expect(back).toHaveLength(1);
    expect(back[0]).toEqual(entry);
  });

  it("重复撤销是幂等的：不会多出一条", async () => {
    const entry = await createDietEntry(base);
    await deleteDietEntry(entry.id);
    await restoreDietEntry(entry);
    expect(await restoreDietEntry(entry)).toBe("restored");
    expect(await listDietEntries()).toHaveLength(1);
  });

  it("同 id 被别的标签页改成别的克数：拒绝覆盖，对方的版本活着", async () => {
    const entry = await createDietEntry(base);
    await deleteDietEntry(entry.id);

    const theirs = { ...entry, grams: 250 };
    const store = JSON.parse(fake.getItem("exercise.journal.v2") as string) as {
      dietEntries: Record<string, unknown>;
    };
    store.dietEntries[entry.id] = theirs;
    fake.setItem("exercise.journal.v2", JSON.stringify(store));

    expect(await restoreDietEntry(entry)).toBe("conflict");
    const back = await listDietEntries();
    expect(back[0].grams).toBe(250);
  });

  it("写不进去（配额满）：撤销返回 failed，条目仍然不在", async () => {
    const entry = await createDietEntry(base);
    await deleteDietEntry(entry.id);

    fake.failWrite = true;
    expect(await restoreDietEntry(entry)).toBe("failed");
    fake.failWrite = false;
    expect(await listDietEntries()).toHaveLength(0);
  });
});

describe("当日合计按 Food 现算", () => {
  it("100 g 鸡胸 = 106 kcal、蛋白 22.5 g（USDA Foundation 值）", async () => {
    const entry = await createDietEntry(base);
    const food = await getFoodById(CHICKEN);
    expect(food).not.toBeNull();
    const macros = scaleMacros(food!.macrosPer100g, entry.grams);
    expect(macros.kcal).toBe(106);
    expect(macros.proteinG).toBe(22.5);
  });
});
