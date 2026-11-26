import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createBodyMetric,
  deleteBodyMetric,
  listBodyMetrics,
  restoreBodyMetric,
  updateBodyMetric,
} from "@/data/repositories/journal";
import { readStore } from "@/data/storage/journal-storage";
import { buildTrend, shiftIsoDay } from "@/features/journal/weight-trend.data";

/**
 * M2-3：身体指标的编辑、撤销与趋势几何。
 *
 * 钉三件容易出的事：
 *   1. 编辑必须 +1 版本号且不动 id/createdAt —— 否则"改过哪次"就再也分不清；
 *   2. 撤销放回的是原条目，指纹只比内容（createdAt 不同不算冲突）；
 *   3. 趋势图的坐标不能出 NaN：同一个体重记两次、只有一条、窗口内没有数据，都得画得出来或明确说画不出来。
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

beforeEach(() => {
  fake = new FakeStorage();
  (globalThis as unknown as { window: { localStorage: Storage } }).window = {
    localStorage: fake as unknown as Storage,
  };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

const base = { date: "2026-11-26", weightKg: 77.9 };

describe("身体指标：编辑与版本号", () => {
  it("新建 revision 从 1 开始", async () => {
    const metric = await createBodyMetric(base);
    expect(metric.revision).toBe(1);
    expect(metric.id.startsWith("b-")).toBe(true);
  });

  it("改一次：值变了、revision 变 2、id 与 createdAt 不变", async () => {
    const created = await createBodyMetric(base);
    const next = await updateBodyMetric(created.id, { ...base, weightKg: 77.4, waistCm: 82 });

    expect(next).not.toBeNull();
    expect(next?.weightKg).toBe(77.4);
    expect(next?.waistCm).toBe(82);
    expect(next?.revision).toBe(2);
    expect(next?.id).toBe(created.id);
    expect(next?.createdAt).toBe(created.createdAt);
  });

  it("再改一次到 3，并且只留一条记录", async () => {
    const created = await createBodyMetric(base);
    await updateBodyMetric(created.id, { ...base, weightKg: 77.5 });
    await updateBodyMetric(created.id, { ...base, weightKg: 77.2 });

    const all = await listBodyMetrics();
    expect(all).toHaveLength(1);
    expect(all[0].revision).toBe(3);
    expect(all[0].weightKg).toBe(77.2);
  });

  it("改不存在的记录返回 null，且不会凭空造一条", async () => {
    const result = await updateBodyMetric("b-nope", base);
    expect(result).toBeNull();
    expect(await listBodyMetrics()).toHaveLength(0);
  });

  it("体脂 700% 被拒（趋势图纵轴会被它拉直）", async () => {
    await expect(createBodyMetric({ ...base, bodyFatPct: 700 })).rejects.toThrow(/体脂率/);
    expect(await listBodyMetrics()).toHaveLength(0);
  });
});

describe("身体指标：删除与撤销", () => {
  it("删了再撤销：读回来与删之前一模一样（含 revision）", async () => {
    const created = await createBodyMetric(base);
    const changed = await updateBodyMetric(created.id, { ...base, weightKg: 77.6 });
    expect(changed).not.toBeNull();

    const snapshot = changed!;
    expect(await deleteBodyMetric(snapshot.id)).toBe(true);
    expect(await listBodyMetrics()).toHaveLength(0);

    expect(await restoreBodyMetric(snapshot)).toBe("restored");
    const back = await listBodyMetrics();
    expect(back[0]).toEqual(snapshot);
  });

  it("撤销幂等：同一条放回两次仍是 restored，不会变成两条", async () => {
    const metric = await createBodyMetric(base);
    await deleteBodyMetric(metric.id);
    expect(await restoreBodyMetric(metric)).toBe("restored");
    expect(await restoreBodyMetric(metric)).toBe("restored");
    expect(await listBodyMetrics()).toHaveLength(1);
  });

  it("同 id 已被改成别的数值 → conflict，且对方的版本活着", async () => {
    const metric = await createBodyMetric(base);
    await deleteBodyMetric(metric.id);

    // 模拟「另一个标签页」在同一天记了同 id 的另一条
    const store = readStore();
    expect(store.bodyMetrics).toBeDefined();
    const other = { ...metric, weightKg: 80, revision: 2, createdAt: "2026-11-26T08:00:00+08:00" };
    await restoreBodyMetric(other);

    expect(await restoreBodyMetric(metric)).toBe("conflict");
    const all = await listBodyMetrics();
    expect(all[0].weightKg).toBe(80);
  });

  it("写不进去 → failed，记录仍然不在", async () => {
    const metric = await createBodyMetric(base);
    await deleteBodyMetric(metric.id);
    fake.failWrite = true;
    expect(await restoreBodyMetric(metric)).toBe("failed");
    expect(await listBodyMetrics()).toHaveLength(0);
  });
});

describe("趋势几何 buildTrend", () => {
  const today = "2026-11-26";

  it("窗口内按日期升序，点数 = 记录数，偏移天数等距", () => {
    const geo = buildTrend(
      [
        { date: "2026-11-26", weightKg: 77.9 },
        { date: "2026-11-19", weightKg: 78.4 },
      ],
      7,
      today,
    );

    // 7 天窗口从 11-20 起算，11-19 那条被排除
    expect(geo.count).toBe(1);
    expect(geo.single).toBe(true);
    expect(geo.path).toBe("");

    const wider = buildTrend(
      [
        { date: "2026-11-26", weightKg: 77.9 },
        { date: "2026-11-19", weightKg: 78.4 },
      ],
      30,
      today,
    );
    expect(wider.count).toBe(2);
    expect(wider.points[0].weightKg).toBe(78.4);
    expect(wider.points[1].weightKg).toBe(77.9);
    expect(wider.deltaKg).toBe(-0.5);
    expect(wider.path.startsWith("M")).toBe(true);
    expect(wider.path).toContain("L");
  });

  it("同一个体重记两次不会产生 NaN 坐标", () => {
    const geo = buildTrend(
      [
        { date: "2026-11-24", weightKg: 78 },
        { date: "2026-11-25", weightKg: 78 },
        { date: "2026-11-26", weightKg: 78 },
      ],
      7,
      today,
    );

    for (const p of geo.points) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
    }
    expect(geo.path.includes("NaN")).toBe(false);
    expect(geo.deltaKg).toBe(0);
    // 三点重合在水平线上：纵轴给了 ±0.5 的假区间
    expect(geo.yMax - geo.yMin).toBeGreaterThan(0.5);
  });

  it("窗口内没有数据 → empty，不画路径", () => {
    const geo = buildTrend([{ date: "2026-01-01", weightKg: 80 }], 7, today);
    expect(geo.empty).toBe(true);
    expect(geo.count).toBe(0);
    expect(geo.path).toBe("");
    expect(geo.areaPath).toBeNull();
    expect(geo.deltaKg).toBeNull();
  });

  it("坏日期被跳过，不会把整张图带崩", () => {
    const geo = buildTrend(
      [
        { date: "好像是个日期", weightKg: 80 },
        { date: "2026-11-26", weightKg: 77.9 },
      ],
      7,
      today,
    );
    expect(geo.count).toBe(1);
    expect(Number.isFinite(geo.points[0].x)).toBe(true);
  });

  it("shiftIsoDay 跨月正确（窗口边界不用手算）", () => {
    expect(shiftIsoDay("2026-11-01", -1)).toBe("2026-10-31");
    expect(shiftIsoDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftIsoDay("2026-11-26", -29)).toBe("2026-10-28");
  });
});
