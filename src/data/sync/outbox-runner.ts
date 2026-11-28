/**
 * 离线写穿队列的**落盘与重放**（M3-4 第二半）——这一层才碰 localStorage 与适配器。
 *
 * 分工：
 *   `outbox.ts`      纯逻辑（入队、退避、LWW），可单测；
 *   `outbox-runner.ts` 本项目（读写存储 + 调用适配器），只用真实浏览器验证。
 *
 * 【为什么不把"发请求"也放进纯逻辑】
 * 一旦队列模块 import 了适配器，它就会顺带把 supabase-js 拉进单测环境，
 * 而单测只想验证"顺序、退避、冲突"这些规则。所以按接口注入，重放器不知道背后是云还是本地。
 */

import type { JournalAdapter } from "@/data/adapters/journal-adapter";
import {
  appendOperation,
  coerceOutbox,
  dueOperations,
  EMPTY_OUTBOX,
  pendingCount,
  recordFailure,
  removeOperation,
  type OutboxOperation,
  type OutboxState,
} from "./outbox";

export const OUTBOX_STORAGE_KEY = "exercise.outbox.v1";

/** 队列发生变化时广播（页头的「待同步 n 条」靠它刷新，不用轮询）。 */
export const OUTBOX_CHANGED_EVENT = "outbox:changed";

function announce(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(OUTBOX_CHANGED_EVENT));
  } catch {
    // 广播失败不影响队列本身
  }
}

/** 重放结果里每个操作的归因，便于界面说人话。 */
export type ReplayOutcome = "synced" | "already-there" | "failed";

export interface ReplayReport {
  readonly synced: number;
  readonly alreadyThere: number;
  readonly failed: number;
  readonly lastError: string | null;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readOutbox(): OutboxState {
  const ls = storage();
  if (!ls) return EMPTY_OUTBOX;
  try {
    const raw = ls.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return EMPTY_OUTBOX;
    return coerceOutbox(JSON.parse(raw));
  } catch {
    // 坏 JSON：当作空队列，但**不要删掉原文**——留给导出/排错
    return EMPTY_OUTBOX;
  }
}

export function writeOutbox(state: OutboxState): void {
  const ls = storage();
  if (!ls) return;
  try {
    ls.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 队列写不进去时不能假装成功：调用方会看到计数没变
  }
}

export function enqueue(operation: OutboxOperation): OutboxState {
  const next = appendOperation(readOutbox(), operation);
  writeOutbox(next);
  announce();
  return next;
}

export function outboxPendingCount(): number {
  return pendingCount(readOutbox());
}

/**
 * 订阅「队列里有几条待同步」。
 *
 * 为什么不复用 `sync-engine` 的状态：引擎只在**云端模式**启动，而队列本身两种模式都存在
 * （登录时入队的、退出后残留的都得能被看见）。页头角标直接订阅存储，才不会出现
 * 「明明有 2 条没同步，页头却说 0」这种最让人不放心的状态。
 */
export function subscribeOutboxCount(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChanged = () => listener();
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === OUTBOX_STORAGE_KEY) listener();
  };
  window.addEventListener(OUTBOX_CHANGED_EVENT, onChanged);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(OUTBOX_CHANGED_EVENT, onChanged);
    window.removeEventListener("storage", onStorage);
  };
}

/** 把一条操作交给适配器执行。返回 `"already-there"` 表示云端已经是这个状态（不算失败）。 */
async function dispatch(adapter: JournalAdapter, op: OutboxOperation): Promise<ReplayOutcome> {
  const payload = (op.payload ?? {}) as Record<string, unknown>;

  switch (op.kind) {
    case "workout.create":
    case "workout.restore": {
      const log = payload.log;
      if (!log) throw new Error("队列里的训练记录缺少 log 字段");
      const result = await adapter.restoreWorkout(log as never);
      if (result === "failed") throw new Error("云端拒绝了这条训练记录");
      return result === "conflict" ? "already-there" : "synced";
    }
    case "workout.update": {
      const updated = await adapter.updateWorkout(op.targetId, payload.input as never);
      if (!updated) throw new Error("云端没有这一行（可能在别处被删了）");
      return "synced";
    }
    case "workout.delete": {
      const ok = await adapter.deleteWorkout(op.targetId);
      if (!ok) throw new Error("云端删除失败");
      return "synced";
    }
    case "body.create":
    case "body.restore": {
      const metric = payload.metric;
      if (!metric) throw new Error("队列里的身体指标缺少 metric 字段");
      const result = await adapter.restoreBodyMetric(metric as never);
      if (result === "failed") throw new Error("云端拒绝了这条身体指标");
      return result === "conflict" ? "already-there" : "synced";
    }
    case "body.update": {
      const updated = await adapter.updateBodyMetric(op.targetId, payload.input as never);
      if (!updated) throw new Error("云端没有这一行（可能在别处被删了）");
      return "synced";
    }
    case "body.delete": {
      const ok = await adapter.deleteBodyMetric(op.targetId);
      if (!ok) throw new Error("云端删除失败");
      return "synced";
    }
    case "diet.create":
    case "diet.restore": {
      const entry = payload.entry;
      if (!entry) throw new Error("队列里的饮食条目缺少 entry 字段");
      const result = await adapter.restoreDietEntry(entry as never);
      if (result === "failed") throw new Error("云端拒绝了这条饮食记录");
      return result === "conflict" ? "already-there" : "synced";
    }
    case "diet.delete": {
      const ok = await adapter.deleteDietEntry(op.targetId);
      if (!ok) throw new Error("云端删除失败");
      return "synced";
    }
    case "routine.create":
    case "routine.restore": {
      const routine = payload.routine;
      if (!routine) throw new Error("队列里的计划缺少 routine 字段");
      const result = await adapter.restoreRoutine(routine as never);
      if (result === "failed") throw new Error("云端拒绝了这份计划");
      return result === "conflict" ? "already-there" : "synced";
    }
    case "routine.update": {
      const updated = await adapter.updateRoutine(op.targetId, payload.input as never);
      if (!updated) throw new Error("云端没有这一行（可能在别处被删了）");
      return "synced";
    }
    case "routine.delete": {
      const ok = await adapter.deleteRoutine(op.targetId);
      if (!ok) throw new Error("云端删除失败");
      return "synced";
    }
    default: {
      const exhaustive: never = op.kind;
      throw new Error(`未知的队列操作：${String(exhaustive)}`);
    }
  }
}

/**
 * 按入队顺序重放一批。**一条失败不阻塞后面的**（后面的可能是别的记录），
 * 失败的那条按退避留到下次；成功的出队。
 */
export async function replayOutbox(
  adapter: JournalAdapter,
  nowMs: number = Date.now(),
  limit = 20,
): Promise<ReplayReport> {
  let state = readOutbox();
  const batch = dueOperations(state, nowMs, limit);
  let synced = 0;
  let alreadyThere = 0;
  let failed = 0;
  let lastError: string | null = null;

  for (const op of batch) {
    try {
      const outcome = await dispatch(adapter, op);
      state = removeOperation(readOutbox(), op.id);
      writeOutbox(state);
      announce();
      if (outcome === "synced") synced += 1;
      else alreadyThere += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      state = recordFailure(readOutbox(), op.id, message, nowMs);
      writeOutbox(state);
      announce();
      failed += 1;
      lastError = message;
    }
  }

  return { synced, alreadyThere, failed, lastError };
}

export function clearOutbox(): void {
  writeOutbox(EMPTY_OUTBOX);
}
