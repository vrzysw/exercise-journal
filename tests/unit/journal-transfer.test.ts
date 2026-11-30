import { describe, expect, it } from "vitest";
import {
  EXPORT_FORMAT,
  parseJournalFile,
  serializeJournal,
  toCsv,
} from "@/data/storage/journal-transfer";
import type { JournalStore } from "@/domain";

/**
 * 导出 / 导入的单测（M2-5）。
 *
 * 这里守的是"数据搬家不丢不串"：往返一次后 id、时间戳、版本号、组次顺序都要原样，
 * 以及"别人给的文件坏了"时，说清楚坏在哪、别把界面搞白屏。
 */

const store: JournalStore = {
  version: 2,
  workouts: {
    "w-1": {
      id: "w-1",
      date: "2026-11-24",
      sessionName: '上肢 · 推，"加粗"',
      durationMin: 55,
      note: "第一行\n第二行",
      sets: [
        { exerciseId: "bench-press", reps: 8, weightKg: 60, rpe: 8 },
        { exerciseId: "bench-press", reps: 8, weightKg: 60 },
        { exerciseId: "cable-fly", reps: 12, weightKg: 15 },
      ],
      createdAt: "2026-11-24T08:00:00.000Z",
      updatedAt: "2026-11-24T09:30:00.000Z",
      revision: 3,
    },
    "w-2": {
      id: "w-2",
      date: "2026-11-20",
      sessionName: "下肢 · 蹲",
      durationMin: 40,
      note: null,
      sets: [{ exerciseId: "back-squat", reps: 5, weightKg: 100 }],
      createdAt: "2026-11-20T08:00:00.000Z",
      updatedAt: "2026-11-20T08:40:00.000Z",
      revision: 1,
    },
  },
  dietEntries: {
    "d-1": { id: "d-1", date: "2026-11-24", slot: "lunch", foodId: "f-chicken-breast", grams: 150, createdAt: "2026-11-24T12:00:00.000Z" },
  },
  bodyMetrics: {
    "b-1": {
      id: "b-1",
      date: "2026-11-24",
      weightKg: 77.9,
      bodyFatPct: null,
      waistCm: 83,
      note: "晨起空腹",
      createdAt: "2026-11-24T07:10:00.000Z",
      revision: 2,
    },
  },
  routines: {
    "r-1": {
      id: "r-1",
      name: "周一 · 上肢推",
      note: null,
      items: [
        { exerciseId: "bench-press", targetSets: 4, targetReps: 8, note: null },
        { exerciseId: "cable-fly", targetSets: 3, targetReps: 12, note: "最后两组放慢" },
      ],
      createdAt: "2026-11-24T08:00:00.000Z",
      updatedAt: "2026-11-25T08:00:00.000Z",
      revision: 1,
    },
  },
};

const exported = () => serializeJournal(store, "2026-11-26T00:00:00.000Z");

describe("导出 / 导入：往返不丢东西", () => {
  it("导出文件带头（format / version / 条数），store 原样可读", () => {
    const raw = JSON.parse(exported()) as {
      format: string;
      version: number;
      exportedAt: string;
      counts: Record<string, number>;
      store: JournalStore;
    };
    expect(raw.format).toBe(EXPORT_FORMAT);
    expect(raw.version).toBe(2);
    expect(raw.exportedAt).toBe("2026-11-26T00:00:00.000Z");
    expect(raw.counts).toEqual({ workouts: 2, dietEntries: 1, bodyMetrics: 1, routines: 1 });
    expect(raw.store.workouts["w-1"].sets).toHaveLength(3);
  });

  it("导出 → 解析 → 每一张表逐条相等（含 id、时间戳、revision）", () => {
    const parsed = parseJournalFile(exported());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.fromVersion).toBe(2);
    expect(parsed.skipped).toEqual([]);
    expect(parsed.counts).toEqual({ workouts: 2, dietEntries: 1, bodyMetrics: 1, routines: 1 });
    expect(parsed.store).toEqual(store);
  });

  it("组次顺序与 rpe 的「有/没有」都保留下来", () => {
    const parsed = parseJournalFile(exported());
    if (!parsed.ok) throw new Error(parsed.error);
    const sets = parsed.store.workouts["w-1"].sets;
    expect(sets.map((s) => s.exerciseId)).toEqual(["bench-press", "bench-press", "cable-fly"]);
    expect(sets[0].rpe).toBe(8);
    expect("rpe" in sets[1]).toBe(false);
  });
});

describe("导入：坏文件要说清楚坏在哪", () => {
  it("不是 JSON → 明确说解析失败", () => {
    const parsed = parseJournalFile("<html>不是备份</html>");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toContain("JSON");
  });

  it("不是本站格式 → 点出 format 对不上", () => {
    const parsed = parseJournalFile(JSON.stringify({ format: "some-other-app", version: 1, store: {} }));
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toContain("some-other-app");
  });

  it("来自更新版本 → 宁可拒绝，也不丢字段地硬导", () => {
    const parsed = parseJournalFile(JSON.stringify({ format: EXPORT_FORMAT, version: 3, store: {} }));
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toContain("v3");
    expect(parsed.error).toContain("升级");
  });

  it("找不到 store → 报「找不到日志数据」", () => {
    const parsed = parseJournalFile(JSON.stringify({ format: EXPORT_FORMAT, version: 2 }));
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toContain("store");
  });
});

describe("导入：老文件与脏数据", () => {  it("v1 的备份（没有 routines 栏）能导，补成空计划表", () => {
    const v1 = {
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: "2026-11-20T00:00:00.000Z",
      store: { workouts: store.workouts, dietEntries: store.dietEntries, bodyMetrics: store.bodyMetrics },
    };
    const parsed = parseJournalFile(JSON.stringify(v1));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.fromVersion).toBe(1);
    expect(parsed.store.routines).toEqual({});
    expect(parsed.skipped).toEqual([]);
  });

  it("缺 sessionName 的那条训练被跳过，其余照进，并报告跳过了多少条", () => {
    const broken = JSON.parse(exported()) as { store: JournalStore };
    // @ts-expect-error 故意写坏：真实场景来自手改文件
    delete broken.store.workouts["w-2"].sessionName;

    const parsed = parseJournalFile(JSON.stringify(broken));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(Object.keys(parsed.store.workouts)).toEqual(["w-1"]);
    expect(parsed.skipped).toEqual(["训练记录 1 条（缺 sessionName）"]);
  });

  it("组次里 reps 坏了 → 整条训练跳过（不保留半条），原因点名到组次", () => {
    const broken = JSON.parse(exported()) as { store: JournalStore };
    // @ts-expect-error 故意写坏
    delete broken.store.workouts["w-1"].sets[1].reps;

    const parsed = parseJournalFile(JSON.stringify(broken));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.store.workouts["w-1"]).toBeUndefined();
    expect(parsed.store.workouts["w-2"]).toBeDefined();
    expect(parsed.skipped.join()).toContain("组次缺 reps");
  });

  it("饮食 slot 不认识 → 跳过并点名", () => {
    const broken = JSON.parse(exported()) as { store: JournalStore };
    // @ts-expect-error 故意写坏
    broken.store.dietEntries["d-1"].slot = "midnight-snack";

    const parsed = parseJournalFile(JSON.stringify(broken));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.store.dietEntries).toEqual({});
    expect(parsed.skipped.join()).toContain("slot 不认识");
  });

  it("身体指标三个值全空 → 跳过（这种记录在界面上也表达不出来）", () => {
    const broken = JSON.parse(exported()) as { store: JournalStore };
    broken.store.bodyMetrics["b-1"].weightKg = null;
    broken.store.bodyMetrics["b-1"].waistCm = null;
    broken.store.bodyMetrics["b-1"].bodyFatPct = null;

    const parsed = parseJournalFile(JSON.stringify(broken));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.store.bodyMetrics).toEqual({});
    expect(parsed.skipped.join()).toContain("三个值全空");
  });
});

describe("导出 CSV：Excel 打开不乱码不串列", () => {
  const lines = (text: string) => text.replace(/^\uFEFF/, "").split("\r\n");

  it("训练表：BOM + CRLF + 表头 + 总容量取整，按日期排序", () => {
    const csv = toCsv("workouts", store);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("\r\n");

    const rows = lines(csv);
    expect(rows[0]).toBe("id,date,sessionName,durationMin,setCount,volumeKg,note,createdAt,updatedAt,revision");
    // 按日期升序：11-20 在前，11-24 在后
    expect(rows[1].startsWith("w-2,2026-11-20")).toBe(true);
    // w-1 的总容量 = 8*60 + 8*60 + 12*15 = 1140
    expect(rows[2]).toContain(",1140,");
  });

  it("字段含逗号 / 引号 / 换行时按 RFC 4180 转义", () => {
    const csv = toCsv("workouts", store);
    // 训练名里既有逗号又有中文引号，整格要被引号包住
    expect(csv).toContain('"上肢 · 推，""加粗"""');
    // 备注里有换行，整格必须带引号，否则会多出一行
    const rows = lines(csv).filter((r) => r !== "");
    expect(rows).toHaveLength(3);
  });

  it("组次表：一行一组，setIndex 从 1 开始，rpe 空就是空", () => {
    const rows = lines(toCsv("sets", store)).filter((r) => r !== "");
    expect(rows[0]).toBe("workoutId,date,sessionName,setIndex,exerciseId,reps,weightKg,rpe");
    const w1 = rows.filter((r) => r.startsWith("w-1,"));
    expect(w1).toHaveLength(3);
    // 训练名里有逗号，整格被引号包住，所以这里不做裸 split
    expect(w1[0]).toMatch(/,1,bench-press,8,60,8$/);
    expect(w1[1]).toMatch(/,2,bench-press,8,60,$/);
    expect(w1[2]).toMatch(/,3,cable-fly,12,15,$/);
  });

  it("体重表：按日期排序，没填的列留空", () => {
    const rows = lines(toCsv("body", store)).filter((r) => r !== "");
    expect(rows[0]).toBe("id,date,weightKg,waistCm,bodyFatPct,note,createdAt,revision");
    expect(rows[1]).toBe("b-1,2026-11-24,77.9,83,,晨起空腹,2026-11-24T07:10:00.000Z,2");
  });
});

describe("「没填时长」的训练不许在往返里丢（M3-5 备份发现的真 bug）", () => {
  const noDuration: JournalStore = {
    version: 2,
    workouts: {
      "w-x": {
        id: "w-x",
        date: "2026-11-30",
        sessionName: "下肢 · 蹲",
        durationMin: null,
        note: null,
        sets: [{ exerciseId: "bench-press", reps: 8, weightKg: 60 }],
        createdAt: "2026-11-30T01:00:00.000Z",
        updatedAt: "2026-11-30T01:00:00.000Z",
        revision: 1,
      },
    },
    dietEntries: {},
    bodyMetrics: {},
    routines: {},
  };

  it("导出再导入，这条训练还在、durationMin 仍是 null", () => {
    const parsed = parseJournalFile(serializeJournal(noDuration));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.skipped).toEqual([]);
    expect(Object.keys(parsed.store.workouts)).toEqual(["w-x"]);
    expect(parsed.store.workouts["w-x"].durationMin).toBeNull();
  });

  it("负数时长仍然算坏数据（不是把它当没填放过）", () => {
    const bad = JSON.parse(serializeJournal(noDuration)) as {
      store: { workouts: Record<string, { durationMin: number | null }> };
    };
    bad.store.workouts["w-x"].durationMin = -5;
    const parsed = parseJournalFile(JSON.stringify(bad));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(Object.keys(parsed.store.workouts)).toEqual([]);
    expect(parsed.skipped).toContain("训练记录 1 条（durationMin 不能为负）");
  });
});
