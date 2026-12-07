import { describe, expect, it } from "vitest";
import {
  DEFAULT_REST_SECONDS,
  REST_MAX_SECONDS,
  REST_MIN_SECONDS,
  adjustRemainingMs,
  clampRestSeconds,
  formatRestClock,
  restDurationMs,
} from "@/features/journal/rest-timer";

describe("clampRestSeconds", () => {
  it("非数字回落默认值", () => {
    expect(clampRestSeconds(Number.NaN)).toBe(DEFAULT_REST_SECONDS);
    expect(clampRestSeconds(Number.POSITIVE_INFINITY)).toBe(DEFAULT_REST_SECONDS);
  });

  it("夹在 15–600 秒之间", () => {
    expect(clampRestSeconds(0)).toBe(REST_MIN_SECONDS);
    expect(clampRestSeconds(9999)).toBe(REST_MAX_SECONDS);
    expect(clampRestSeconds(90)).toBe(90);
  });

  it("四舍五入到整秒", () => {
    expect(clampRestSeconds(89.4)).toBe(89);
    expect(clampRestSeconds(89.6)).toBe(90);
  });
});

describe("restDurationMs", () => {
  it("默认 90 秒", () => {
    expect(restDurationMs()).toBe(90_000);
  });

  it("同样经过夹取", () => {
    expect(restDurationMs(0)).toBe(REST_MIN_SECONDS * 1000);
    expect(restDurationMs(9999)).toBe(REST_MAX_SECONDS * 1000);
  });
});

describe("formatRestClock", () => {
  it("按秒向上取整，余数秒显示两位", () => {
    expect(formatRestClock(90_000)).toBe("1:30");
    expect(formatRestClock(65_000)).toBe("1:05");
    expect(formatRestClock(500)).toBe("0:01");
  });

  it("0 与负数都显示 0:00", () => {
    expect(formatRestClock(0)).toBe("0:00");
    expect(formatRestClock(-500)).toBe("0:00");
  });

  it("超过 10 分钟仍按分:秒显示", () => {
    expect(formatRestClock(601_000)).toBe("10:01");
  });
});

describe("adjustRemainingMs", () => {
  it("正常加减 15 秒", () => {
    expect(adjustRemainingMs(90_000, 15)).toBe(105_000);
    expect(adjustRemainingMs(90_000, -15)).toBe(75_000);
  });

  it("下限为 0，上限为 10 分钟", () => {
    expect(adjustRemainingMs(5_000, -15)).toBe(0);
    expect(adjustRemainingMs(599_000, 15)).toBe(REST_MAX_SECONDS * 1000);
  });
});
