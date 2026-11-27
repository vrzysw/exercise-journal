import { describe, expect, it } from "vitest";
import { deriveJournalStatus, describeJournalStatus, isoToDayNumber, mondayOf } from "@/features/journal/status";

const log = (date: string, sets: { reps: number; weightKg: number }[] = [{ reps: 8, weightKg: 60 }]) => ({
  date,
  sets,
});

describe("journal-status：今日状态全部从记录现算", () => {
  it("没有记录：不说谎，也不显示 0 天前", () => {
    const s = deriveJournalStatus([], "2026-11-26");
    expect(s).toEqual({
      lastDate: null,
      daysSince: null,
      weekCount: 0,
      weekVolumeKg: 0,
      totalCount: 0,
    });
    expect(describeJournalStatus(s)).toBe("还没有记录，先记一笔");
  });

  it("今天练过 → 0 天；昨天 → 1 天；五天前 → 5 天", () => {
    expect(deriveJournalStatus([log("2026-11-26")], "2026-11-26").daysSince).toBe(0);
    expect(describeJournalStatus(deriveJournalStatus([log("2026-11-26")], "2026-11-26"))).toBe(
      "今天已经练过 · 本周 1 次",
    );
    expect(describeJournalStatus(deriveJournalStatus([log("2026-11-25")], "2026-11-26"))).toBe(
      "昨天练的 · 本周 1 次",
    );
    const five = deriveJournalStatus([log("2026-11-21")], "2026-11-26");
    expect(five.daysSince).toBe(5);
    expect(describeJournalStatus(five)).toBe("上次训练在 5 天前 · 本周 0 次");
  });

  it("取最近一次：多条目时 lastDate 是最大的那天", () => {
    const s = deriveJournalStatus([log("2026-11-10"), log("2026-11-24"), log("2026-11-17")], "2026-11-26");
    expect(s.lastDate).toBe("2026-11-24");
    expect(s.daysSince).toBe(2);
    expect(s.totalCount).toBe(3);
  });

  it("本周从周一起算：周日的记录不算进本周，周一那条算", () => {
    // 2026-11-26 是周四 → 本周一 = 2026-11-23
    expect(mondayOf("2026-11-26")).toBe("2026-11-23");
    const s = deriveJournalStatus([log("2026-11-22"), log("2026-11-23")], "2026-11-26");
    expect(s.weekCount).toBe(1);
  });

  it("今天是周日时，本周一仍回退 6 天（不是自己）", () => {
    // 2026-11-29 是周日
    expect(mondayOf("2026-11-29")).toBe("2026-11-23");
  });

  it("跨年也算得对：2026-01-01（周四）的周一是 2025-12-29", () => {
    expect(mondayOf("2026-01-01")).toBe("2025-12-29");
  });

  it("本周总容量取整，未来日期不算进本周（但计入历史总数）", () => {
    const s = deriveJournalStatus(
      [log("2026-11-24", [{ reps: 8, weightKg: 60 }, { reps: 3, weightKg: 42.5 }]), log("2026-12-01")],
      "2026-11-26",
    );
    expect(s.weekCount).toBe(1);
    expect(s.weekVolumeKg).toBe(608); // 480 + 127.5 → 607.5 → 608
    expect(s.totalCount).toBe(2);
  });

  it("坏日期直接忽略：既不进本周，也不污染 lastDate", () => {
    const s = deriveJournalStatus([log("2026-11-24"), { date: "20261124", sets: [] }], "2026-11-26");
    expect(s.totalCount).toBe(1);
    expect(s.lastDate).toBe("2026-11-24");
  });

  it("isoToDayNumber 只认 YYYY-MM-DD", () => {
    expect(isoToDayNumber("2026-11-24")).toBeTypeOf("number");
    expect(isoToDayNumber("2026-11-31")).toBeTypeOf("number"); // Date.UTC 会顺延，格式对就算数
    expect(isoToDayNumber("2026/11/24")).toBeNull();
    expect(isoToDayNumber("")).toBeNull();
  });
});
