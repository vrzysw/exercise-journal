"use client";

import { useState, useSyncExternalStore } from "react";

import { getSyncStatus, subscribeSyncStatus, syncNow } from "@/data/sync/sync-engine";

/**
 * `/journal/data` 顶部的队列面板（M3-4b）。
 *
 * 为什么要有「立即重试」：人是不会相信「它自己会好的」。哪怕定时器 30 秒后一定会跑，
 * 给一个按钮，等待才不折磨人。
 */
export function OutboxPanel() {
  const status = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
  const [busy, setBusy] = useState(false);

  async function retry(): Promise<void> {
    setBusy(true);
    try {
      await syncNow();
    } finally {
      setBusy(false);
    }
  }

  if (status.pending === 0 && status.lastError === null) return null;

  return (
    <section className="border border-line bg-surface p-4" data-outbox-panel>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold tracking-wide">
          待同步
          <span className="ml-2 font-mono text-[11px] text-muted" data-outbox-panel-pending>
            {status.pending} 条
          </span>
        </h2>
        <button
          type="button"
          onClick={() => void retry()}
          disabled={busy || status.syncing}
          data-outbox-retry
          className="border border-accent/60 px-3 py-1 text-[12px] text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
        >
          {busy || status.syncing ? "正在重试…" : "立即重试"}
        </button>
      </div>

      <p className="mt-2 text-[12px] leading-relaxed text-muted">
        这些操作先存在这台设备上，联网后按顺序补到云端。断网时记的东西不会丢。
      </p>

      {status.lastError !== null && (
        <p className="mt-2 text-[12px] leading-relaxed text-warn" data-outbox-error>
          上一次没成功：{status.lastError}
        </p>
      )}
    </section>
  );
}
