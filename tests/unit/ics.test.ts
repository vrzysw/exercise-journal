import { describe, expect, it } from "vitest";
import { buildWorkoutIcs, foldIcsLine, icsEscape } from "@/features/journal/ics";

const base = {
  id: "w-1",
  date: "2026-11-24",
  sessionName: "下肢 · 蹲",
  durationMin: 60,
  lines: ["1. 杠铃卧推 60 kg × 8", "2. 杠铃划船 40 kg × 10"],
  now: "2026-11-27T01:02:03.000Z",
};

describe("ics：把一次训练交给系统日历", () => {
  it("骨架齐全，CRLF 换行且末尾也有一个", () => {
    const text = buildWorkoutIcs(base);
    expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(text.endsWith("\r\n")).toBe(true);
    expect(text).toContain("VERSION:2.0");
    expect(text).toContain("PRODID:-//EXERCISE//Journal//ZH-CN");
    expect(text).toContain("BEGIN:VEVENT");
    expect(text).toContain("END:VEVENT");
    expect(text).toContain("END:VCALENDAR");
    expect(text.split("\r\n").filter((line) => line === "").length).toBe(1); // 只有末尾那个空串
  });

  it("全天事件：DTSTART 是当天，DTEND 是次日（iCalendar 里 end 不含当日）", () => {
    const text = buildWorkoutIcs(base);
    expect(text).toContain("DTSTART;VALUE=DATE:20261124");
    expect(text).toContain("DTEND;VALUE=DATE:20261125");
  });

  it("跨月/跨年时次日算得对", () => {
    expect(buildWorkoutIcs({ ...base, date: "2026-11-30" })).toContain("DTEND;VALUE=DATE:20261201");
    expect(buildWorkoutIcs({ ...base, date: "2026-12-31" })).toContain("DTEND;VALUE=DATE:20270101");
    expect(buildWorkoutIcs({ ...base, date: "2028-02-28" })).toContain("DTEND;VALUE=DATE:20280229");
  });

  it("UID 由记录 id 派生，DTSTAMP 用传入时间（测试可复现）", () => {
    const text = buildWorkoutIcs(base);
    expect(text).toContain("UID:w-1@exercise.local");
    expect(text).toContain("DTSTAMP:20261127T010203Z");
  });

  it("摘要与描述里的分号、逗号、反斜杠、换行都转义", () => {
    const text = buildWorkoutIcs({
      ...base,
      sessionName: "上肢; 推,拉\\混合",
      lines: ["第一行\n第二行"],
    });
    expect(text).toContain("SUMMARY:上肢\\; 推\\,拉\\\\混合");
    expect(text).toContain("第一行\\n第二行");
  });

  it("时长没填就不写那行，不编数字", () => {
    expect(buildWorkoutIcs(base)).toContain("训练时长 60 分钟");
    const noDuration = buildWorkoutIcs({ ...base, durationMin: null });
    expect(noDuration).not.toContain("训练时长");
    expect(noDuration).toContain("1. 杠铃卧推 60 kg × 8");
  });

  it("描述里带非医疗建议的口径（与全站一致）", () => {
    expect(buildWorkoutIcs(base)).toContain("非医疗建议");
  });

  it("坏日期直接抛：导出一个错位的日历比不导出更糟", () => {
    expect(() => buildWorkoutIcs({ ...base, date: "2026/11/24" })).toThrow(/日期格式不对/);
  });
});

describe("ics：折行遵守 75 字节（中文一个字 3 字节，最容易踩）", () => {
  it("短行原样返回", () => {
    expect(foldIcsLine("SUMMARY:短")).toBe("SUMMARY:短");
  });

  it("长行折开，每行不超过 75 字节，拼回去等于原文", () => {
    const line = `DESCRIPTION:${"深蹲".repeat(30)}`;
    const folded = foldIcsLine(line);
    const parts = folded.split("\r\n ");
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(parts.join("")).toBe(line);
  });

  it("不会把一个汉字劈成两半（拼回去不乱码）", () => {
    const line = `DESCRIPTION:${"背".repeat(40)}`;
    const restored = foldIcsLine(line).split("\r\n ").join("");
    expect(restored).toBe(line);
    expect(restored).not.toContain("\uFFFD");
  });

  it("整份文件里每一物理行都 ≤75 字节", () => {
    const text = buildWorkoutIcs({ ...base, lines: Array.from({ length: 20 }, (_, i) => `${i + 1}. 硬拉 100 kg × 5`) });
    for (const line of text.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

describe("icsEscape", () => {
  it("只转义 RFC 5545 规定的那几个字符", () => {
    expect(icsEscape("a,b;c\\d")).toBe("a\\,b\\;c\\\\d");
    expect(icsEscape("a\r\nb")).toBe("a\\nb");
    expect(icsEscape("普通文字 123")).toBe("普通文字 123");
  });
});
