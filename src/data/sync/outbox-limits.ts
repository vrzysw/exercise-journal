/**
 * 队列容量与单条体积的硬闸（M3-4b）。
 *
 * 为什么要有上限：localStorage 只有约 5MB，而队列是"越攒越多"的东西。
 * M0-3 已经吃过一次配额满的亏（那次是整份日志写不进去）。与其让队列悄悄把配额吃光，
 * 不如在**入队那一刻**就拒绝，并明确告诉人"还有多少没同步，先联网"。
 */

/** 队列最多压多少条操作。 */
export const MAX_OUTBOX_OPERATIONS = 200;

/** 单条操作负载最多多少字节（序列化后）。 */
export const MAX_OUTBOX_PAYLOAD_BYTES = 32 * 1024;

/**
 * 失败项到这个数就该提醒人清理了（M4-8）。
 *
 * 它**不是硬上限**：失败项和排队项一样占容量（`MAX_OUTBOX_OPERATIONS` 收拾它们），
 * 但绝不允许因为"太满了"就自动丢掉——那正是 M4-7 要防的静默失败。
 * 所以这里只是一个提醒阈值，界面据此说一句"建议先清掉一些"。
 */
export const MAX_FAILED_WARN = 15;

export type EnqueueRejectReason = "queue-full" | "payload-too-large";

export function payloadBytes(payload: unknown): number {
  try {
    const text = JSON.stringify(payload ?? null);
    return new TextEncoder().encode(text).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

export function rejectMessage(reason: EnqueueRejectReason): string {
  if (reason === "queue-full") {
    return `本地还压着 ${MAX_OUTBOX_OPERATIONS} 条没同步的记录，先联网让它们上去，再来记新的。`;
  }
  return "这一条太大了，没法先存在本地（超过 32KB）。先把内容拆小，或联网后再保存。";
}
