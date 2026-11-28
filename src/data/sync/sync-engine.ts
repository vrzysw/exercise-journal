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
import { OUTBOX_CHANGED_EVENT, OUTBOX_STORAGE_KEY, outboxPendingCount, readOutbox, replayOutbox } from "./outbox-runner";

export interface SyncStatus {
  readonly pending: number;
  readonly syncing: boolean;
  readonly lastError: string | null;
  readonly lastSyncedAt: string | null;
}

const IDLE: SyncStatus = { pending: 0, syncing: false, lastError: null, lastSyncedAt: null };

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

export function subscribeSyncStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 队列内容被别处改动（入队/出队）时，把计数同步到界面上。 */
function refreshPending(): void {
  emit({ pending: outboxPendingCount() });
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
      lastError: report.failed > 0 ? report.lastError : null,
      lastSyncedAt: report.synced > 0 || report.alreadyThere > 0 ? new Date().toISOString() : status.lastSyncedAt,
    });
  } catch (error) {
    emit({
      syncing: false,
      pending: outboxPendingCount(),
      lastError: error instanceof Error ? error.message : String(error),
    });
  }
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
