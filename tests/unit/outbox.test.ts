import { describe, expect, it } from "vitest";
import {
  appendOperation,
  backoffMs,
  coerceOutbox,
  conflictWinner,
  dueOperations,
  EMPTY_OUTBOX,
  failedOperations,
  MAX_BACKOFF_MS,
  MAX_DELIVERY_ATTEMPTS,
  nextRetryAt,
  pendingCount,
  recordFailure,
  removeOperation,
  requeueOperation,
  totalCount,
  type OutboxOperation,
  type OutboxKind,
} from "@/data/sync/outbox";

function op(over: Partial<OutboxOperation> & { id: string; kind: OutboxKind; targetId: string }): OutboxOperation {
  return {
    payload: null,
    at: "2026-11-28T10:00:00.000Z",
    attempts: 0,
    nextAttemptAt: 0,
    lastError: null,
    status: "pending",
    failedAt: null,
    ...over,
  };
}

describe("outbox：入队与合并", () => {
  it("空队列入队后有一条待同步", () => {
    const state = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "workout.create", targetId: "w-1" }));
    expect(pendingCount(state)).toBe(1);
    expect(state.operations[0].id).toBe("o1");
  });

  it("同一条记录「先建再改」只留一条，且保留 create 的操作 id 与时间", () => {
    const created = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "workout.create", targetId: "w-1" }));
    const updated = appendOperation(
      created,
      op({ id: "o2", kind: "workout.update", targetId: "w-1", at: "2026-11-28T10:05:00.000Z" }),
    );
    expect(updated.operations).toHaveLength(1);
    expect(updated.operations[0].id).toBe("o1");
    expect(updated.operations[0].kind).toBe("workout.update");
    expect(updated.operations[0].at).toBe("2026-11-28T10:00:00.000Z");
    expect(updated.operations[0].attempts).toBe(0);
  });

  it("同一条记录连改两次只留最后一次", () => {
    const first = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "body.update", targetId: "b-1" }));
    const second = appendOperation(
      first,
      op({ id: "o2", kind: "body.update", targetId: "b-1", at: "2026-11-28T10:09:00.000Z" }),
    );
    expect(second.operations).toHaveLength(1);
    expect(second.operations[0].id).toBe("o2");
    expect(second.operations[0].at).toBe("2026-11-28T10:09:00.000Z");
  });

  it("不同前缀的同名 id 不会被合并（训练与身体指标各算各的）", () => {
    const a = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "workout.create", targetId: "w-1" }));
    const b = appendOperation(a, op({ id: "o2", kind: "body.create", targetId: "b-1" }));
    expect(pendingCount(b)).toBe(2);
  });

  it("已经排了删除，后面的修改不会把删除挤掉", () => {
    const create = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "diet.create", targetId: "d-1" }));
    const removed = appendOperation(create, op({ id: "o2", kind: "diet.delete", targetId: "d-1" }));
    const updated = appendOperation(
      removed,
      op({ id: "o3", kind: "diet.create", targetId: "d-1", at: "2026-11-28T10:11:00.000Z" }),
    );
    expect(updated.operations).toHaveLength(2);
    expect(updated.operations[1].kind).toBe("diet.create");
  });
});

describe("outbox：何时重放与退避", () => {
  it("刚入队的操作立刻可重放", () => {
    const state = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "routine.create", targetId: "r-1" }));
    expect(dueOperations(state, Date.parse("2026-11-28T10:00:00.000Z"))).toHaveLength(1);
  });

  it("失败一次后要等退避时间，期间不再重放", () => {
    const state = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "routine.create", targetId: "r-1" }));
    const now = Date.parse("2026-11-28T10:00:00.000Z");
    const failed = recordFailure(state, "o1", "网络断了", now);

    expect(failed.operations[0].attempts).toBe(1);
    expect(failed.operations[0].lastError).toBe("网络断了");
    expect(dueOperations(failed, now + 500)).toHaveLength(0);
    expect(dueOperations(failed, now + backoffMs(1))).toHaveLength(1);
    expect(nextRetryAt(failed)).toBe(now + backoffMs(1));
  });

  it("退避翻倍但有上限 60 秒", () => {
    expect(backoffMs(1)).toBe(1_000);
    expect(backoffMs(2)).toBe(2_000);
    expect(backoffMs(3)).toBe(4_000);
    expect(backoffMs(6)).toBe(32_000);
    expect(backoffMs(7)).toBe(MAX_BACKOFF_MS);
    expect(backoffMs(50)).toBe(MAX_BACKOFF_MS);
    expect(backoffMs(0)).toBe(0);
  });

  it("重放成功出队，其它条不受影响", () => {
    const a = appendOperation(EMPTY_OUTBOX, op({ id: "o1", kind: "workout.create", targetId: "w-1" }));
    const b = appendOperation(a, op({ id: "o2", kind: "workout.create", targetId: "w-2" }));
    const after = removeOperation(b, "o1");
    expect(after.operations.map((item) => item.id)).toEqual(["o2"]);
  });

  it("批量重放按入队顺序，且受 limit 限制", () => {
    let state = EMPTY_OUTBOX;
    for (let i = 0; i < 5; i += 1) {
      state = appendOperation(state, op({ id: `o${i}`, kind: "workout.create", targetId: `w-${i}` }));
    }
    const batch = dueOperations(state, Date.parse("2026-11-28T10:00:00.000Z"), 2);
    expect(batch.map((item) => item.id)).toEqual(["o0", "o1"]);
  });
});

describe("outbox：从存储读回来的脏数据", () => {
  it("坏一条只丢一条，其余照常", () => {
    const state = coerceOutbox({
      operations: [
        { id: "ok", kind: "workout.create", targetId: "w-1", at: "2026-11-28T10:00:00.000Z" },
        { id: "", kind: "workout.create", targetId: "w-2", at: "2026-11-28T10:00:00.000Z" },
        { id: "bad-kind", kind: "workout.explode", targetId: "w-3", at: "2026-11-28T10:00:00.000Z" },
        { id: "no-target", kind: "workout.create", at: "2026-11-28T10:00:00.000Z" },
        "不是对象",
      ],
    });
    expect(state.operations.map((item) => item.id)).toEqual(["ok"]);
    expect(state.operations[0].attempts).toBe(0);
  });

  it("整个字段不是数组时返回空队列（不清空存储，只是读成空）", () => {
    expect(coerceOutbox(null).operations).toHaveLength(0);
    expect(coerceOutbox({ operations: "nope" }).operations).toHaveLength(0);
    expect(coerceOutbox({}).operations).toHaveLength(0);
  });

  it("缺失的 attempts / nextAttemptAt 兜成 0，负数也兜回 0", () => {
    const state = coerceOutbox({
      operations: [
        {
          id: "o1",
          kind: "diet.create",
          targetId: "d-1",
          at: "2026-11-28T10:00:00.000Z",
          attempts: -3,
          nextAttemptAt: -1,
        },
      ],
    });
    expect(state.operations[0].attempts).toBe(0);
    expect(state.operations[0].nextAttemptAt).toBe(0);
    expect(state.operations[0].lastError).toBeNull();
  });
});

describe("outbox：LWW 归属", () => {
  it("本地更晚则本地赢，云端更晚则云端赢", () => {
    expect(conflictWinner("2026-11-28T10:10:00.000Z", "2026-11-28T10:00:00.000Z")).toBe("local");
    expect(conflictWinner("2026-11-28T09:00:00.000Z", "2026-11-28T10:00:00.000Z")).toBe("remote");
  });

  it("时间相同判 tie（调用方按云端处理）", () => {
    expect(conflictWinner("2026-11-28T10:00:00.000Z", "2026-11-28T10:00:00.000Z")).toBe("tie");
  });

  it("时间戳解析不了时保守判云端赢，不拿坏数据覆盖好数据", () => {
    expect(conflictWinner("昨天", "2026-11-28T10:00:00.000Z")).toBe("remote");
    expect(conflictWinner("2026-11-28T10:00:00.000Z", "")).toBe("remote");
  });
});

/**
 * M4-7 失败箱：队列必须区分「还会自己好」和「需要人管」。
 *
 * 背景：M3-4 的「失败永不出队」是故意的（不许静默丢数据），但它把「云端这辈子都不会收」
 * 的操作也一直重试——时长填 0 那次就永久卡在「待同步 1 条」。下面这些测试钉的是新契约：
 * 会自动重放的才算 pending，放弃的挂 failed 等人处置，但**绝不消失**。
 */
describe("outbox：失败态与放弃", () => {
  const NOW = Date.parse("2026-11-30T10:00:00.000Z");

  it("普通失败仍是 pending：次数 +1、按退避排下次、不设 failedAt", () => {
    const state = recordFailure({ operations: [op({ id: "o1", kind: "workout.create", targetId: "w-1" })] }, "o1", "网络断了", NOW);
    const [first] = state.operations;
    expect(first.status).toBe("pending");
    expect(first.failedAt).toBeNull();
    expect(first.attempts).toBe(1);
    expect(first.nextAttemptAt).toBeGreaterThan(NOW);
    expect(first.lastError).toBe("网络断了");
  });

  it("终局失败立刻挂 failed 并记下时刻（不再安排退避）", () => {
    const state = recordFailure({ operations: [op({ id: "o1", kind: "workout.create", targetId: "w-1" })] }, "o1", "违反检查约束", NOW, true);
    const [first] = state.operations;
    expect(first.status).toBe("failed");
    expect(first.failedAt).toBe(new Date(NOW).toISOString());
    // 还在队列里：放弃自动重放 ≠ 丢掉这条操作
    expect(pendingCount(state)).toBe(0);
    expect(totalCount(state)).toBe(1);
  });

  it("failed 的不再自动重放，pending 的照常", () => {
    const state = {
      operations: [
        op({ id: "p1", kind: "workout.create", targetId: "w-1" }),
        op({ id: "f1", kind: "workout.create", targetId: "w-2", status: "failed", failedAt: "2026-11-30T09:00:00.000Z" }),
      ],
    };
    const due = dueOperations(state as never, NOW + 60_000);
    expect(due.map((o) => o.id)).toEqual(["p1"]);
  });

  it("手动重试：回到 pending、清掉退避与 failedAt，但保留试过几次", () => {
    const failed = recordFailure(
      { operations: [op({ id: "o1", kind: "workout.create", targetId: "w-1", attempts: 2 })] },
      "o1",
      "违反检查约束",
      NOW,
      true,
    );
    const back = requeueOperation(failed, "o1");
    const [first] = back.operations;
    expect(first.status).toBe("pending");
    expect(first.failedAt).toBeNull();
    expect(first.nextAttemptAt).toBe(0);
    expect(first.attempts).toBe(3);
    expect(dueOperations(back, NOW).map((o) => o.id)).toEqual(["o1"]);
  });

  it("老数据没有 status 字段时按 pending 读，不许因为缺字段就当已放弃", () => {
    const state = coerceOutbox({
      operations: [{ id: "o1", kind: "workout.create", targetId: "w-1", payload: null, at: "2026-11-28T10:00:00.000Z" }],
    });
    expect(state.operations[0].status).toBe("pending");
    expect(state.operations[0].failedAt).toBeNull();
    expect(pendingCount(state)).toBe(1);
  });

  it("用户又改了这一行 → 合并后的操作重新排队（之前放弃的结论作废）", () => {
    const failed = {
      operations: [
        op({ id: "c1", kind: "workout.update", targetId: "w-1", status: "failed", failedAt: "2026-11-30T09:00:00.000Z" }),
      ],
    };
    const merged = appendOperation(failed as never, op({ id: "c2", kind: "workout.update", targetId: "w-1" }));
    expect(merged.operations).toHaveLength(1);
    expect(merged.operations[0].status).toBe("pending");
    expect(merged.operations[0].failedAt).toBeNull();
  });

  it("总数 vs 待同步：failed 计入容量、不计入角标", () => {
    const state = {
      operations: [
        op({ id: "p1", kind: "workout.create", targetId: "w-1" }),
        op({ id: "f1", kind: "workout.create", targetId: "w-2", status: "failed", failedAt: "2026-11-30T09:00:00.000Z" }),
      ],
    };
    expect(pendingCount(state as never)).toBe(1);
    expect(totalCount(state as never)).toBe(2);
    expect(failedOperations(state as never).map((o) => o.id)).toEqual(["f1"]);
  });

  it("自动重试上限是个明确的数（不是隐式的）", () => {
    expect(MAX_DELIVERY_ATTEMPTS).toBe(5);
  });
});
