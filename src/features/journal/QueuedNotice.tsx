"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

import { getOutboxServerSnapshot, getOutboxSnapshot, subscribeOutboxState } from "@/data/sync/outbox-runner";
import type { OutboxOperation } from "@/data/sync/outbox";
import { ROUTES } from "@/lib/routes";

/**
 * 「这一条还没上传」（docs/17 #30，M4-8）。
 *
 * 为什么需要它：断网时新增一条记录，界面会跳回详情页，一切看起来都成功了——
 * 而它其实只在本机。全局的「待同步 n 条」在页头，是另一件事（还有别的几条在排队）；
 * 用户此刻关心的是**眼前这一条**。
 *
 * 读的是落盘队列（不是内存事件），所以刷新页面、隔天再看都还是准的。
 */

/** 这条记录当前压在队列里吗？（pending 或 failed 都算） */
export function useQueuedOperation(targetId: string): OutboxOperation | null {
  const queue = useSyncExternalStore(subscribeOutboxState, getOutboxSnapshot, getOutboxServerSnapshot);
  return queue.operations.find((op) => op.targetId === targetId) ?? null;
}

/** 列表用：哪些 id 现在压在队列里，以及是排队还是失败。 */
export function useQueuedMap(): ReadonlyMap<string, OutboxOperation["status"]> {
  const queue = useSyncExternalStore(subscribeOutboxState, getOutboxSnapshot, getOutboxServerSnapshot);
  return new Map(queue.operations.map((op) => [op.targetId, op.status]));
}

/**
 * 详情页顶上的一条说明。没有排队操作时什么都不渲染。
 */
export function QueuedNotice({ targetId }: { targetId: string }) {
  const op = useQueuedOperation(targetId);
  if (!op) return null;

  const failed = op.status === "failed";

  return (
    <div
      data-queued-state={op.status}
      className={
        failed
          ? "flex flex-wrap items-baseline justify-between gap-2 border border-accent/50 border-l-2 bg-accent/[0.06] px-4 py-2.5"
          : "flex flex-wrap items-baseline justify-between gap-2 border border-line border-l-2 border-l-warn bg-surface/60 px-4 py-2.5"
      }
    >
      <span className="text-[12px] leading-relaxed">
        <span className={failed ? "font-semibold text-accent" : "font-semibold text-ink"}>
          {failed ? "这一条没能上传到云端" : "这一条还没上传到云端"}
        </span>
        <span className="ml-2 text-muted">
          {failed
            ? "自动重试已经放弃了，去数据页看看原因。本机这条记录还在。"
            : "已经存进这台设备，联网后会自动补上去。本机这条记录不会丢。"}
        </span>
      </span>
      <Link
        href={ROUTES.journalData}
        className="text-[11px] text-muted underline-offset-2 transition-colors hover:text-accent hover:underline"
      >
        看同步队列 →
      </Link>
    </div>
  );
}

/** 列表里跟在标题后面的小标记。 */
export function QueuedChip({ status }: { status: OutboxOperation["status"] }) {
  return (
    <span
      data-queued-chip={status}
      className={
        status === "failed"
          ? "shrink-0 border border-accent/60 px-1.5 py-0.5 text-[9px] text-accent"
          : "shrink-0 border border-warn/50 px-1.5 py-0.5 text-[9px] text-warn"
      }
    >
      {status === "failed" ? "未上传" : "待上传"}
    </span>
  );
}
