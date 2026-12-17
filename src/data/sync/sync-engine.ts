/**
 * 同步引擎（M3-4b）——决定"什么时候去重放队列"。
 *
 * 三个触发点，都在这里，别在别处偷偷加重试：
 *   ① 启动时（页面加载）队列非空 → 立刻试一次；
 *   ② 浏览器 `online` 事件 → 立刻试一次（这是人最期待的时机）；
 *   ③ 每 30 秒一次**低频兜底**：只在"云端模式 + 队列非空"时跑。
 *      为什么不更快：退避已经在出队逻辑里做了，外层再高频重试只会把退避的意义抵消掉。
 *
 * 状态用 `useSyncExternalStore` 暴露给界面（页头的「待同步 n 条」）。**不做全局 Provider**——
 * M3-4a 那次在根布局外包一层客户端组件，导致客户端导航时旧树残留、e2e 直接报双节点。
 */

import type { JournalAdapter } from "@/data/adapters/journal-adapter";
import {
  OUTBOX_CHANGED_EVENT,
  OUTBOX_STORAGE_KEY,
  outboxFailureCount,
  outboxPendingCount,
  readOutbox,
  replayOutbox,
  retryQueuedOperation,
} from "./outbox-runner";

export interface SyncStatus {
  readonly pending: number;
  /** 自动重放已放弃、等人处置的条数（失败箱）。 */
  readonly failed: number;
  readonly syncing: boolean;
  readonly lastError: string | null;
  readonly lastSyncedAt: string | null;
}

const IDLE: SyncStatus = { pending: 0, failed: 0, syncing: false, lastError: null, lastSyncedAt: null };

let status: SyncStatus = IDLE;
let adapter: JournalAdapter | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let started = false;
const listeners = new Set<() => void>();

function emit(next: Partial<SyncStatus>): void {
  status = { ...status, ...next };
  for (const listener of listeners) listener();
}

export function getSyncStatus(): SyncStatus {
  return status;
}

/**
 * 水合首帧用的固定快照：服务端渲染时同步引擎还没启动，状态恒为 IDLE。
 * 若直接把 `getSyncStatus` 当服务端快照，客户端页面加载时可能已经在跑同步，
 * 水合首帧读到非空状态 → 与服务端 HTML 不一致（React #418 一类）。M15-4 修复。
 */
export function getSyncStatusServerSnapshot(): SyncStatus {
  return IDLE;
}

export function subscribeSyncStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 队列内容被别处改动（入队/出队）时，把计数同步到界面上。 */
function refreshPending(): void {
  emit({ pending: outboxPendingCount(), failed: outboxFailureCount() });
}

export async function syncNow(): Promise<void> {
  if (!adapter || status.syncing) return;
  if (outboxPendingCount() === 0) {
    refreshPending();
    return;
  }
  emit({ syncing: true });
  try {
    const report = await replayOutbox(adapter);
    emit({
      syncing: false,
      pending: outboxPendingCount(),
      failed: outboxFailureCount(),
      // 只有「还会自己好」的失败才配写在「上一次没成功」里；
      // 终局失败转进失败箱，逐条说的是同一件事，不必再喊一遍。
      lastError: report.failed > 0 && outboxPendingCount() > 0 ? report.lastError : null,
      lastSyncedAt: report.synced > 0 || report.alreadyThere > 0 ? new Date().toISOString() : status.lastSyncedAt,
    });
  } catch (error) {
    emit({
      syncing: false,
      pending: outboxPendingCount(),
      failed: outboxFailureCount(),
      lastError: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * 「重试失败项」：把挂起的操作全部放回队列并立刻同步一次。
 *
 * 为什么是全部而不是逐条：界面上逐条有各自的重试按钮，这里回答的是
 * 「我大概知道原因了，都再试一遍」——一条一条点十次没人受得了。
 */
export async function retryFailed(): Promise<void> {
  for (const op of readOutbox().operations) {
    if (op.status === "failed") retryQueuedOperation(op.id);
  }
  refreshPending();
  await syncNow();
}

const onOnline = (): void => {
  void syncNow();
};

export function startSync(nextAdapter: JournalAdapter): void {
  adapter = nextAdapter;
  refreshPending();

  if (started || typeof window === "undefined") return;
  started = true;

  window.addEventListener("online", onOnline);
  window.addEventListener(OUTBOX_CHANGED_EVENT, refreshPending);
  // 别的标签页改了队列，也得刷新计数
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === OUTBOX_STORAGE_KEY) refreshPending();
  });

  timer = setInterval(() => {
    if (outboxPendingCount() > 0) void syncNow();
  }, 30_000);

  if (outboxPendingCount() > 0) void syncNow();
}

export function stopSync(): void {
  adapter = null;
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
  if (started && typeof window !== "undefined") {
    window.removeEventListener("online", onOnline);
  }
  started = false;
  status = IDLE;
  for (const listener of listeners) listener();
}

/** 测试与「切回本机」时用：把内存状态清干净（不动存储里的队列）。 */
export function resetSyncForTests(): void {
  adapter = null;
  status = { ...IDLE, pending: readOutbox().operations.length };
}
