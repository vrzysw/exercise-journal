/**
 * 写穿队列的适配器包装（M3-4b）。
 *
 * 语义只有三条，写在这里免得以后又解释一遍：
 * ① **新增 / 删除 / 撤销**：先试云端，网络断了就入队，并返回一个"乐观结果"，
 *    界面当成成功继续走 —— 地铁里记一笔不该被打断；
 * ② **修改**：离线时**直接拒绝**，不排队。理由是修改必须带上原行的 `revision` 做乐观锁，
 *    离线时拿不到云端当前版本，排队重放只会拿一个过期版本去覆盖别人；
 *    与其假装成功，不如说清楚"联网后再改"。
 * ③ 队列满了（200 条）或单条过大（32KB）：**当场报错**，绝不静默丢弃。
 *
 * 什么时候算"网络断了"：见 `isNetworkError`。判错方向很关键——把编程错误当成网络错误
 * 会让人以为"它自己会好"，其实永远不会。
 */

import type { JournalAdapter } from "@/data/adapters/journal-adapter";
import type {
  BodyMetric,
  DietLogEntry,
  Routine,
  WorkoutLog,
} from "@/domain";
import { enqueue, outboxPendingCount } from "./outbox-runner";
import {
  MAX_OUTBOX_OPERATIONS,
  MAX_OUTBOX_PAYLOAD_BYTES,
  payloadBytes,
  rejectMessage,
  type EnqueueRejectReason,
} from "./outbox-limits";
import type { OutboxKind } from "./outbox";

export const OFFLINE_EDIT_MESSAGE = "现在连不上云端，修改先做不了——等联网后再改这一条。";

/** 队列里拒绝入队时抛的错。界面直接展示 `message`。 */
export class OutboxRejectedError extends Error {
  constructor(readonly reason: EnqueueRejectReason) {
    super(rejectMessage(reason));
    this.name = "OutboxRejectedError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * 只认这几类"网络够不着"的错误：`TypeError: Failed to fetch`、`AbortError`、
 * Supabase 客户端在断网时抛的 `{ message: "TypeError: fetch failed" }`、以及带 `status: 0` 的对象。
 * **不把 4xx/5xx 当网络错误**——那是服务端在明确拒绝，重放一百次也一样。
 */
export function isNetworkError(error: unknown): boolean {
  if (typeof error === "string") {
    return /failed to fetch|network ?error|fetch failed|load failed|aborted/i.test(error);
  }
  if (!isRecord(error)) return false;
  if (isRecord(error) && "status" in error && error.status === 0) return true;
  const name = typeof error.name === "string" ? error.name : "";
  if (name === "AbortError") return true;
  const message = typeof error.message === "string" ? error.message : "";
  return /failed to fetch|network ?error|fetch failed|load failed|aborted/i.test(message);
}

export interface QueuedAdapterOptions {
  readonly now?: () => string;
  readonly newId?: (prefix: "w" | "b" | "d" | "r") => string;
}

interface QueueSpec {
  readonly kind: OutboxKind;
  readonly payload: unknown;
}

function enqueueOrThrow(spec: QueueSpec, targetId: string, nowIso: string): void {
  if (outboxPendingCount() >= MAX_OUTBOX_OPERATIONS) throw new OutboxRejectedError("queue-full");
  if (payloadBytes(spec.payload) > MAX_OUTBOX_PAYLOAD_BYTES) {
    throw new OutboxRejectedError("payload-too-large");
  }
  enqueue({
    id: `${spec.kind}:${targetId}:${Date.parse(nowIso) || 0}`,
    kind: spec.kind,
    targetId,
    payload: spec.payload,
    at: nowIso,
    attempts: 0,
    nextAttemptAt: 0,
    lastError: null,
  });
}

/**
 * 包一层。注意：只有写方法被包；读方法原样透传（读失败就是失败，缓存读结果会让界面显示过期数据）。
 */
export function withOfflineQueue(adapter: JournalAdapter, options: QueuedAdapterOptions = {}): JournalAdapter {
  const now = options.now ?? (() => new Date().toISOString());
  const newId = options.newId ?? defaultNewId;

  const queued: JournalAdapter = {
    ...adapter,

    async createWorkout(input) {
      try {
        return await adapter.createWorkout(input);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const at = now();
        const log: WorkoutLog = {
          id: newId("w"),
          date: input.date,
          sessionName: input.sessionName.trim(),
          durationMin: input.durationMin ?? null,
          note: input.note ?? null,
          sets: input.sets.map((set) => ({
            exerciseId: set.exerciseId,
            reps: set.reps,
            weightKg: set.weightKg,
            ...(typeof set.rpe === "number" ? { rpe: set.rpe } : {}),
          })),
          createdAt: at,
          updatedAt: at,
          revision: 1,
        } as WorkoutLog;
        enqueueOrThrow({ kind: "workout.create", payload: { log } }, log.id, at);
        return log;
      }
    },

    async updateWorkout(id, input) {
      try {
        return await adapter.updateWorkout(id, input);
      } catch (error) {
        if (isNetworkError(error)) throw new Error(OFFLINE_EDIT_MESSAGE);
        throw error;
      }
    },

    async deleteWorkout(id) {
      try {
        return await adapter.deleteWorkout(id);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "workout.delete", payload: null }, id, now());
        return true;
      }
    },

    async restoreWorkout(log) {
      try {
        return await adapter.restoreWorkout(log);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "workout.restore", payload: { log } }, log.id, now());
        return "restored";
      }
    },

    async createBodyMetric(input) {
      try {
        return await adapter.createBodyMetric(input);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const at = now();
        const metric: BodyMetric = {
          id: newId("b"),
          date: input.date,
          weightKg: input.weightKg,
          waistCm: input.waistCm ?? null,
          bodyFatPct: input.bodyFatPct ?? null,
          note: input.note ?? null,
          createdAt: at,
          revision: 1,
        } as BodyMetric;
        enqueueOrThrow({ kind: "body.create", payload: { metric } }, metric.id, at);
        return metric;
      }
    },

    async updateBodyMetric(id, input) {
      try {
        return await adapter.updateBodyMetric(id, input);
      } catch (error) {
        if (isNetworkError(error)) throw new Error(OFFLINE_EDIT_MESSAGE);
        throw error;
      }
    },

    async deleteBodyMetric(id) {
      try {
        return await adapter.deleteBodyMetric(id);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "body.delete", payload: null }, id, now());
        return true;
      }
    },

    async restoreBodyMetric(metric) {
      try {
        return await adapter.restoreBodyMetric(metric);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "body.restore", payload: { metric } }, metric.id, now());
        return "restored";
      }
    },

    async createDietEntry(input) {
      try {
        return await adapter.createDietEntry(input);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const at = now();
        const entry: DietLogEntry = {
          id: newId("d"),
          date: input.date,
          slot: input.slot,
          foodId: input.foodId,
          grams: Math.round(input.grams),
          createdAt: at,
        } as DietLogEntry;
        enqueueOrThrow({ kind: "diet.create", payload: { entry } }, entry.id, at);
        return entry;
      }
    },

    async deleteDietEntry(id) {
      try {
        return await adapter.deleteDietEntry(id);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "diet.delete", payload: null }, id, now());
        return true;
      }
    },

    async restoreDietEntry(entry) {
      try {
        return await adapter.restoreDietEntry(entry);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "diet.restore", payload: { entry } }, entry.id, now());
        return "restored";
      }
    },

    async createRoutine(input) {
      try {
        return await adapter.createRoutine(input);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const at = now();
        const routine: Routine = {
          id: newId("r"),
          name: input.name.trim(),
          note: input.note ?? null,
          items: input.items.map((item) => ({
            exerciseId: item.exerciseId,
            targetSets: Math.round(item.targetSets),
            targetReps: Math.round(item.targetReps),
            note: item.note ?? null,
          })),
          createdAt: at,
          updatedAt: at,
          revision: 1,
        } as Routine;
        enqueueOrThrow({ kind: "routine.create", payload: { routine } }, routine.id, at);
        return routine;
      }
    },

    async updateRoutine(id, input) {
      try {
        return await adapter.updateRoutine(id, input);
      } catch (error) {
        if (isNetworkError(error)) throw new Error(OFFLINE_EDIT_MESSAGE);
        throw error;
      }
    },

    async deleteRoutine(id) {
      try {
        return await adapter.deleteRoutine(id);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "routine.delete", payload: null }, id, now());
        return true;
      }
    },

    async restoreRoutine(routine) {
      try {
        return await adapter.restoreRoutine(routine);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        enqueueOrThrow({ kind: "routine.restore", payload: { routine } }, routine.id, now());
        return "restored";
      }
    },
  };

  return queued;
}

function defaultNewId(prefix: "w" | "b" | "d" | "r"): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}${random}`;
}
