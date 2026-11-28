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
}

export interface OutboxState {
  operations: readonly OutboxOperation[];
}

export const EMPTY_OUTBOX: OutboxState = { operations: [] };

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
    operations.push({
      id,
      kind,
      targetId,
      payload: item.payload ?? null,
      at,
      attempts,
      nextAttemptAt,
      lastError: typeof item.lastError === "string" ? item.lastError : null,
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
      };
      return { operations };
    }
  }

  operations.push(operation);
  return { operations };
}

/** 现在可以重放的操作（按入队顺序，最多 `limit` 条）。 */
export function dueOperations(state: OutboxState, nowMs: number, limit = 20): readonly OutboxOperation[] {
  return state.operations
    .filter((op) => op.nextAttemptAt === 0 || op.nextAttemptAt <= nowMs)
    .slice(0, limit);
}

/** 一次重放失败：次数 +1，并按退避安排下一次；**不清除操作**（清除就等于静默丢数据）。 */
export function recordFailure(
  state: OutboxState,
  operationId: string,
  error: string,
  nowMs: number,
): OutboxState {
  return {
    operations: state.operations.map((op) =>
      op.id === operationId
        ? {
            ...op,
            attempts: op.attempts + 1,
            nextAttemptAt: nowMs + backoffMs(op.attempts + 1),
            lastError: error,
          }
        : op,
    ),
  };
}

/** 重放成功：出队。 */
export function removeOperation(state: OutboxState, operationId: string): OutboxState {
  return { operations: state.operations.filter((op) => op.id !== operationId) };
}

/** 队列里还有多少条没同步（界面上的「待同步 n 条」）。 */
export function pendingCount(state: OutboxState): number {
  return state.operations.length;
}

/** 最早一条的退避到期时间；没有在退避的就返回 null。 */
export function nextRetryAt(state: OutboxState): number | null {
  const times = state.operations.map((op) => op.nextAttemptAt).filter((t) => t > 0);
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
