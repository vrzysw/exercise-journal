/**
 * 离线写穿队列（M3-4）——**纯逻辑，不碰网络、不碰 localStorage、不碰 DOM**。
 *
 * 云端模式下的写操作不总是一次就成功：地铁里、报错、超时。本模块只回答四个问题：
 *   ① 该记哪些操作（`appendOperation`）；
 *   ② 现在哪些可以重放（`dueOperations`）；
 *   ③ 失败了怎么退避（`recordFailure`）；
 *   ④ 同一行两边都改过，谁赢（`conflictWinner`，LWW）。
 *
 * 真正发请求、真正读写存储的代码在 `outbox-runner.ts` 里——这样重放策略可以单测，
 * 而"什么时候真的调接口"只在一个地方。
 *
 * 【为什么是 LWW 而不是 CRDT】
 * 训练记录是"一次训练一份快照"，字段少、没有人同时改同一行的高频场景。
 * CRDT 能合并同一行的两次编辑，但代价是每条记录都要带因果信息、每处读都要合并，
 * 换来的收益在单人训练日志里几乎为零。所以选"时间大的赢，明说会丢一次编辑"。
 */

/** 队列里能出现的操作。`targetId` 是这条操作最终影响的那一行的本地 id（`w-…`/`b-…`/`d-…`/`r-…`）。 */
export type OutboxKind =
  | "workout.create"
  | "workout.update"
  | "workout.delete"
  | "workout.restore"
  | "body.create"
  | "body.update"
  | "body.delete"
  | "body.restore"
  | "diet.create"
  | "diet.delete"
  | "diet.restore"
  | "routine.create"
  | "routine.update"
  | "routine.delete"
  | "routine.restore";

export interface OutboxOperation {
  /** 操作自身的 id（同一条操作只重放一次，重放成功后按它出队）。 */
  id: string;
  kind: OutboxKind;
  /** 受影响的实体 id。同一个 targetId 的多条操作会合并，避免 create 后面排一堆 update。 */
  targetId: string;
  /** 原样保存的入参（对象或基础类型），runner 负责按 kind 还原成适配器调用。 */
  payload: unknown;
  /** 入队时间（ISO），也是 LWW 比较用的时间之一。 */
  at: string;
  /** 已尝试次数；0 表示刚入队、可以立刻重放。 */
  attempts: number;
  /** 下一次允许重放的时间（毫秒时间戳）；0 表示没有退避限制。 */
  nextAttemptAt: number;
  /** 上一次失败的原因，只用于界面提示与排错。 */
  lastError: string | null;
  /**
   * 这条操作还该不该自动重放（M4-7 失败箱）。
   *
   * `pending`：排队中，退避到期就试；
   * `failed`：**自动重放已经放弃**（云端明确拒收，或试满 `MAX_DELIVERY_ATTEMPTS` 次），
   *          留在队列里只为了让人看见并决定「重试」还是「丢弃」。
   *
   * 为什么必须有这个状态：M3-4 的队列「失败永不出队」是故意的（不许静默丢数据），
   * 但它把「云端这辈子都不会收」的操作也一直重试——时长填 0 那次就是永久卡在
   * 「待同步 1 条」，用户只能干看着。区分「还会自己好」和「需要人管」才是诚实的。
   */
  status: OutboxStatus;
  /** 被判为 failed 的时刻（ISO）；`pending` 时为 null。 */
  failedAt: string | null;
}

export type OutboxStatus = "pending" | "failed";

export interface OutboxState {
  operations: readonly OutboxOperation[];
}

export const EMPTY_OUTBOX: OutboxState = { operations: [] };

/**
 * 自动重放试多少次就放弃。
 *
 * 5 次 ≈ 1+2+4+8 秒的退避，够扛过地铁里的一段断网；再多就是在骗人说「马上就好」。
 * 放弃不等于丢：操作还在队列里，只是挂上 `failed`，等人在失败箱里决定。
 */
export const MAX_DELIVERY_ATTEMPTS = 5;


/** 退避上限：1 秒、2、4、8、16、32、60、60…… */
export const MAX_BACKOFF_MS = 60_000;

/** 重放一次失败后，下一次最早什么时候能再试。 */
export function backoffMs(attempts: number): number {
  if (attempts <= 0) return 0;
  const raw = 1_000 * 2 ** (attempts - 1);
  return Math.min(raw, MAX_BACKOFF_MS);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const KINDS: readonly OutboxKind[] = [
  "workout.create",
  "workout.update",
  "workout.delete",
  "workout.restore",
  "body.create",
  "body.update",
  "body.delete",
  "body.restore",
  "diet.create",
  "diet.delete",
  "diet.restore",
  "routine.create",
  "routine.update",
  "routine.delete",
  "routine.restore",
];

function isKind(value: unknown): value is OutboxKind {
  return typeof value === "string" && (KINDS as readonly string[]).includes(value);
}

/**
 * 从存储里读出来的东西一律不可信：坏一条丢一条，**不要因为一条脏数据把整个队列清空**
 * （队列清空意味着那些操作永远不会重放，用户记的东西就真的没了）。
 */
export function coerceOutbox(raw: unknown): OutboxState {
  if (!isRecord(raw) || !Array.isArray(raw.operations)) return EMPTY_OUTBOX;
  const operations: OutboxOperation[] = [];
  for (const item of raw.operations) {
    if (!isRecord(item)) continue;
    const { id, kind, targetId, at } = item;
    if (typeof id !== "string" || id.length === 0) continue;
    if (!isKind(kind)) continue;
    if (typeof targetId !== "string" || targetId.length === 0) continue;
    if (typeof at !== "string" || at.length === 0) continue;
    const attempts = typeof item.attempts === "number" && item.attempts >= 0 ? Math.floor(item.attempts) : 0;
    const nextAttemptAt =
      typeof item.nextAttemptAt === "number" && item.nextAttemptAt >= 0 ? item.nextAttemptAt : 0;
    // 老数据（M3-4 时代）没有 status 字段：一律当 pending，不许因为缺字段就当成「已放弃」
    const status: OutboxStatus = item.status === "failed" ? "failed" : "pending";
    operations.push({
      id,
      kind,
      targetId,
      payload: item.payload ?? null,
      at,
      attempts,
      nextAttemptAt,
      lastError: typeof item.lastError === "string" ? item.lastError : null,
      status,
      failedAt: status === "failed" && typeof item.failedAt === "string" ? item.failedAt : null,
    });
  }
  return { operations };
}

/**
 * 入队。两种合并规则，都是为了"同一行不要排一长串"：
 * ① 同一个 `targetId` 已经有**排队的 create**，再来 update/delete → 就地替换成最新动作，
 *    位置保持不动（保证 create 先于它的后续动作重放）；
 * ② 同一个 `targetId` 已经有**排队的 update**，再来 update → 只留最后一次（中间的没有意义）。
 */
export function appendOperation(state: OutboxState, operation: OutboxOperation): OutboxState {
  const operations = [...state.operations];
  const sameTarget = operations.findIndex((op) => op.targetId === operation.targetId);

  if (sameTarget >= 0) {
    const existing = operations[sameTarget];
    const bothTouchSameRow = existing.kind.split(".")[0] === operation.kind.split(".")[0];
    const canReplace =
      bothTouchSameRow &&
      (existing.kind.endsWith(".create") || operation.kind.endsWith(".update")) &&
      !existing.kind.endsWith(".delete");

    if (canReplace) {
      operations[sameTarget] = {
        ...operation,
        // 保留 create 的操作 id 与入队时间：队列里的顺序与"这条记录何时出现"以第一次为准
        id: existing.kind.endsWith(".create") ? existing.id : operation.id,
        at: existing.kind.endsWith(".create") ? existing.at : operation.at,
        attempts: 0,
        nextAttemptAt: 0,
        // 用户又改了这一行 → 之前「放弃自动重放」的结论作废，重新排队
        status: "pending",
        failedAt: null,
      };
      return { operations };
    }
  }

  operations.push({ ...operation, status: "pending", failedAt: null });
  return { operations };
}

/** 现在可以重放的操作（按入队顺序，最多 `limit` 条）。**已放弃的（failed）不再自动重放。** */
export function dueOperations(state: OutboxState, nowMs: number, limit = 20): readonly OutboxOperation[] {
  return state.operations
    .filter((op) => op.status === "pending")
    .filter((op) => op.nextAttemptAt === 0 || op.nextAttemptAt <= nowMs)
    .slice(0, limit);
}

/**
 * 一次重放失败：次数 +1，并按退避安排下一次；**不清除操作**（清除就等于静默丢数据）。
 *
 * `terminal === true` 表示「再试也不会好」（云端明确拒收 / 试满上限）：
 * 直接挂上 `failedAt` 停止自动重放，等人在失败箱里处置。
 */
export function recordFailure(
  state: OutboxState,
  operationId: string,
  error: string,
  nowMs: number,
  terminal = false,
): OutboxState {
  return {
    operations: state.operations.map((op) => {
      if (op.id !== operationId) return op;
      const attempts = op.attempts + 1;
      return {
        ...op,
        attempts,
        nextAttemptAt: nowMs + backoffMs(attempts),
        lastError: error,
        status: terminal ? "failed" : op.status,
        failedAt: terminal ? new Date(nowMs).toISOString() : op.failedAt,
      };
    }),
  };
}

/** 手动「再试一次」：回到 pending、退避清零（次数保留，界面要显示试过几次）。 */
export function requeueOperation(state: OutboxState, operationId: string): OutboxState {
  return {
    operations: state.operations.map((op) =>
      op.id === operationId ? { ...op, status: "pending", failedAt: null, nextAttemptAt: 0 } : op,
    ),
  };
}

/** 自动重放放弃掉的操作（失败箱里要逐条显示）。 */
export function failedOperations(state: OutboxState): readonly OutboxOperation[] {
  return state.operations.filter((op) => op.status === "failed");
}


/** 重放成功：出队。 */
export function removeOperation(state: OutboxState, operationId: string): OutboxState {
  return { operations: state.operations.filter((op) => op.id !== operationId) };
}

/** 队列里还有多少条**会自动重放**（界面上的「待同步 n 条」）。 */
export function pendingCount(state: OutboxState): number {
  return state.operations.filter((op) => op.status === "pending").length;
}

/** 队列一共压着多少条（含已放弃的）——容量闸要用这个数，否则失败项会悄悄吃光配额。 */
export function totalCount(state: OutboxState): number {
  return state.operations.length;
}

/** 最早一条的退避到期时间；没有在退避的就返回 null（只看还会自动重放的）。 */
export function nextRetryAt(state: OutboxState): number | null {
  const times = state.operations
    .filter((op) => op.status === "pending")
    .map((op) => op.nextAttemptAt)
    .filter((t) => t > 0);
  return times.length === 0 ? null : Math.min(...times);
}

export type ConflictWinner = "local" | "remote" | "tie";

/**
 * 同一行两边都改过的归属判定（LWW）。
 * - 时间能被 `Date.parse` 解析才比较；解析不了**判 remote 赢**（宁可丢本机这一次编辑，
 *   也不要拿一个坏时间戳去覆盖云端的好数据）；
 * - 完全相等判 `tie`，调用方按 remote 处理（同样偏保守）。
 */
export function conflictWinner(localUpdatedAt: string, remoteUpdatedAt: string): ConflictWinner {
  const local = Date.parse(localUpdatedAt);
  const remote = Date.parse(remoteUpdatedAt);
  if (Number.isNaN(local) || Number.isNaN(remote)) return "remote";
  if (local > remote) return "local";
  if (local < remote) return "remote";
  return "tie";
}
