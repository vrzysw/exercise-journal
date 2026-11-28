"use client";

import { useSyncExternalStore } from "react";

import { getSyncStatus, subscribeSyncStatus } from "@/data/sync/sync-engine";
import { ROUTES } from "@/lib/routes";
import Link from "next/link";

/**
 * 页头的「待同步 n 条」。
 *
 * 只在队列非空时出现 —— 平时页头不该多一个"0"的噪音。
 * 点进去是 `/journal/data`，那里有「立即重试」和错误的原话。
 */
export function OutboxBadge() {
  const status = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
  if (status.pending === 0) return null;

  return (
    <Link
      href={ROUTES.journalData}
      data-outbox-pending={status.pending}
      title={status.lastError ?? "断网时记的东西会先存在这台设备上"}
      className="border border-warn/50 px-2 py-1 text-[11px] text-warn transition-colors hover:bg-warn/10"
    >
      {status.syncing ? "同步中…" : `待同步 ${status.pending}`}
    </Link>
  );
}
