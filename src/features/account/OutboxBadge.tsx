"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

import { getSyncStatus, subscribeSyncStatus } from "@/data/sync/sync-engine";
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
  const sync = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
  if (pending === 0 && failed === 0) return null;

  const label = sync.syncing
    ? "同步中…"
    : pending > 0
      ? `待同步 ${pending}${failed > 0 ? ` · 失败 ${failed}` : ""}`
      : `同步失败 ${failed}`;

  return (
    <Link
      href={ROUTES.journalData}
      data-outbox-pending={pending}
      data-outbox-failed={failed}
      title={sync.lastError ?? "断网时记的东西会先存在这台设备上"}
      className="border border-warn/50 px-2 py-1 text-[11px] text-warn transition-colors hover:bg-warn/10"
    >
      {label}
    </Link>
  );
}
