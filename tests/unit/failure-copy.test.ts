import { describe, expect, it } from "vitest";

import { describeQueuedFailure } from "@/data/sync/failure-copy";

/**
 * 云端拒收的人话翻译（M4-8）。
 *
 * 这一层存在的理由：失败箱原来直接甩云端原话，`违反检查约束 workouts_duration_range`
 * 对记训练的人是噪音。但翻译不能瞎猜——认不出来就说认不出来，并让人自己展开看原文。
 */

describe("describeQueuedFailure：把云端原话翻成人话", () => {
  it("42501（权限）→ 说「不属于你」，并给去登录的出口", () => {
    const copy = describeQueuedFailure("错误码 42501（没有权限）");
    expect(copy.human).toContain("不属于你");
    expect(copy.action).toBe("sign-in");
  });

  it("23514（违反 check 约束）→ 说数据不符合云端规则，提到范围", () => {
    const copy = describeQueuedFailure("违反检查约束 workouts_duration_range");
    expect(copy.human).toContain("不符合云端规则");
    expect(copy.hint).toContain("1–600");
    expect(copy.action).toBeNull();
  });

  it("23505（唯一键冲突）→ 说云端已经有同号记录", () => {
    const copy = describeQueuedFailure('duplicate key value violates unique constraint "workouts_pkey"');
    expect(copy.human).toContain("同号记录");
  });

  it("23503（外键）→ 指向「父记录没上去」", () => {
    const copy = describeQueuedFailure("insert or update violates foreign key constraint");
    expect(copy.human).toContain("云端没有");
    expect(copy.hint).toContain("父记录");
  });

  it("22P02（类型不对）→ 让人在本机重存一次", () => {
    const copy = describeQueuedFailure('invalid input syntax for type integer: "abc"');
    expect(copy.human).toContain("类型不对");
  });

  it("认不出来时说实话：不猜原因，让人看原文", () => {
    const copy = describeQueuedFailure("something went sideways");
    expect(copy.human).toContain("没说清原因");
    expect(copy.hint).toContain("原文");
    expect(copy.action).toBeNull();
  });

  it("空错误（老数据或被清过）也走兜底，不抛错", () => {
    expect(describeQueuedFailure(null).human).toBe(describeQueuedFailure("   ").human);
    expect(describeQueuedFailure("").human).toContain("没说清原因");
  });

  it("优先级：同时含权限与约束关键词时，先报权限（那才是真正拦路的东西）", () => {
    const copy = describeQueuedFailure("42501 permission denied · 违反检查约束");
    expect(copy.action).toBe("sign-in");
  });
});
