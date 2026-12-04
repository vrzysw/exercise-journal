import { describe, expect, it } from "vitest";

import { NETWORK_NOTICE_COOLDOWN_MS, shouldShowNetworkNotice } from "@/features/account/network-notice";
import { slowStreaks, type Span, type SpanKind } from "@/lib/telemetry";

let seq = 0;

function span(kind: SpanKind, slow: boolean, ms = slow ? 2000 : 50): Span {
  seq += 1;
  return {
    seq,
    kind,
    label: `${kind}.probe`,
    ms,
    ok: true,
    slow,
    at: 1_700_000_000_000 + seq,
  };
}

describe("连续慢的判定（M5-5）", () => {
  it("同一种操作连续 3 次慢才算数", () => {
    expect(slowStreaks([span("read", true), span("read", true)])).toEqual([]);
    const streaks = slowStreaks([span("read", true), span("read", true), span("read", true)]);
    expect(streaks).toHaveLength(1);
    expect(streaks[0]).toMatchObject({ kind: "read", count: 3 });
  });

  it("恢复一次正常就断掉（提示不该比问题活得久）", () => {
    const streaks = slowStreaks([span("read", true), span("read", true), span("read", false)]);
    expect(streaks).toEqual([]);
  });

  it("读和写交替出现时，各自算各自的连续段", () => {
    // 读 → 写 → 读 → 读：两种操作末尾都慢，读的连续段是 3（中间夹的写不打断）
    const streaks = slowStreaks([
      span("read", true),
      span("write", true),
      span("read", true),
      span("read", true),
    ]);
    const read = streaks.find((s) => s.kind === "read");
    expect(read?.count).toBe(3);
    // 写只有 1 次，够不上 3 次的线，不该单独亮
    expect(streaks.some((s) => s.kind === "write")).toBe(false);
  });

  it("连续段更长的排在前面", () => {
    const streaks = slowStreaks([
      span("write", true),
      span("write", true),
      span("write", true),
      span("read", true),
      span("read", true),
      span("read", true),
      span("read", true),
    ]);
    expect(streaks.map((s) => s.kind)).toEqual(["read", "write"]);
  });
});

describe("提示的显示与 30 分钟节流", () => {
  const streak = { kind: "read" as const, count: 3, ms: 2000, label: "read.listWorkouts" };
  const now = 1_700_000_000_000;

  it("没有连续慢就不显示", () => {
    expect(shouldShowNetworkNotice({ streak: null, visible: false, lastShownAt: 0, now })).toBe(false);
  });

  it("第一次遇到立刻显示", () => {
    expect(shouldShowNetworkNotice({ streak, visible: false, lastShownAt: 0, now })).toBe(true);
  });

  it("正在显示时保持显示（不闪）", () => {
    expect(shouldShowNetworkNotice({ streak, visible: true, lastShownAt: now - 1, now })).toBe(true);
  });

  it("熄灭后 30 分钟内不再重复打扰", () => {
    expect(
      shouldShowNetworkNotice({
        streak,
        visible: false,
        lastShownAt: now - (NETWORK_NOTICE_COOLDOWN_MS - 1),
        now,
      }),
    ).toBe(false);
  });

  it("正好满 30 分钟可以重新显示", () => {
    expect(
      shouldShowNetworkNotice({
        streak,
        visible: false,
        lastShownAt: now - NETWORK_NOTICE_COOLDOWN_MS,
        now,
      }),
    ).toBe(true);
  });
});
