"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

import { getSyncStatus, getSyncStatusServerSnapshot, subscribeSyncStatus } from "@/data/sync/sync-engine";
import { outboxFailureCount, outboxPendingCount, subscribeOutboxCount } from "@/data/sync/outbox-runner";
import { ROUTES } from "@/lib/routes";

/**
 * 页头的「待同步 n 条」/「同步失败 n」。
 *
 * 两条数据来源，故意分开：
 * - **条数**直接读 localStorage 队列（`useSyncExternalStore` + storage/事件订阅）：
 *   不管现在是本机模式还是云端模式、引擎有没有启动，队列里有几条就必须说几条；
 * - **同步中**才读引擎状态（只有云端模式会跑引擎）。
 *
 * 队列空且没有失败时不渲染 —— 页头不该多一个"0"的噪音。
 *
 * 为什么要单独显示「同步失败」：自动重放放弃之后 pending 变 0，
 * 如果角标只看 pending，界面就彻底安静了——用户以为同步好了，其实那条还压着。
 */
export function OutboxBadge() {
  const pending = useSyncExternalStore(subscribeOutboxCount, outboxPendingCount, () => 0);
  const failed = useSyncExternalStore(subscribeOutboxCount, outboxFailureCount, () => 0);
  const sync = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatusServerSnapshot);
  if (pending === 0 && failed === 0) return null;

  // 两种状态各占一个 chip（M4-8）：`待同步 2 · 失败 1` 一行在 390 宽会把「登录」挤掉，
  // 而这两件事的紧急程度也不一样——排队中的会自己好，失败的必须有人去处理。
  return (
    <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap" data-outbox-badges>
      {sync.syncing && (
        <span className="border border-line px-2 py-1 text-[11px] text-muted">同步中…</span>
      )}
      {pending > 0 && (
        <Link
          href={ROUTES.journalData}
          data-outbox-pending={pending}
          data-outbox-failed={failed}
          title={sync.lastError ?? "断网时记的东西会先存在这台设备上，联网后自动补"}
          className="whitespace-nowrap border border-warn/50 px-2 py-1 text-[11px] text-warn transition-colors hover:bg-warn/10"
        >
          待同步 {pending}
        </Link>
      )}
      {failed > 0 && (
        <Link
          href={ROUTES.journalData}
          data-outbox-pending={pending}
          data-outbox-failed={failed}
          title="这几条云端没收，自动重试也放弃了——去数据页看看怎么处理"
          className="whitespace-nowrap border border-accent/60 px-2 py-1 text-[11px] text-accent transition-colors hover:bg-accent/10"
        >
          失败 {failed}
        </Link>
      )}
    </span>
  );
}
