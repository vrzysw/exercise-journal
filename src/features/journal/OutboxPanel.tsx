"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";

import {
  discardQueuedOperation,
  getOutboxSnapshot,
  getOutboxServerSnapshot,
  retryQueuedOperation,
  subscribeOutboxState,
} from "@/data/sync/outbox-runner";
import { describeQueuedFailure } from "@/data/sync/failure-copy";
import { MAX_FAILED_WARN } from "@/data/sync/outbox-limits";
import {
  getSyncStatus,
  getSyncStatusServerSnapshot,
  retryFailed,
  subscribeSyncStatus,
  syncNow,
} from "@/data/sync/sync-engine";
import { ROUTES } from "@/lib/routes";

import type { OutboxOperation } from "@/data/sync/outbox";

/**
 * `/journal/data` 顶部的队列面板（M3-4b）＋ 失败箱（M4-7）。
 *
 * 为什么要有「立即重试」：人是不会相信「它自己会好的」。哪怕定时器 30 秒后一定会跑，
 * 给一个按钮，等待才不折磨人。
 *
 * 为什么还要有失败箱：2026-11-30 那次，一条时长填 0 的记录违反数据库 check 约束，
 * 重放必然失败，而队列按设计「失败永不出队」——于是永远显示「待同步 1 条」。
 * 界面在骗人说「马上就好」，实际是「再试一万次也不会好」。
 * 现在这种操作会被挂起并逐条列出来，能重试，也能丢弃。
 */

/** 队列操作的中文名。给人看的，不必和代码里的 kind 一一对应。 */
const KIND_LABEL: Record<OutboxOperation["kind"], string> = {
  "workout.create": "新建训练记录",
  "workout.update": "修改训练记录",
  "workout.delete": "删除训练记录",
  "workout.restore": "撤销删除训练记录",
  "body.create": "新建身体指标",
  "body.update": "修改身体指标",
  "body.delete": "删除身体指标",
  "body.restore": "撤销删除身体指标",
  "diet.create": "添加饮食记录",
  "diet.delete": "删除饮食记录",
  "diet.restore": "撤销删除饮食记录",
  "routine.create": "新建训练计划",
  "routine.update": "修改训练计划",
  "routine.delete": "删除训练计划",
  "routine.restore": "撤销删除训练计划",
};

function when(iso: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const d = new Date(at);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

/**
 * 从操作携带的原始数据里，挑出人能认出来的一句话。
 *
 * 为什么不直接显示 targetId：`w-1723…` 这种东西对用户没有意义，
 * 他认的是「11月30日 下肢 · 蹲」。找不到合适的字段就不硬编，只显示动作名。
 */
function targetLabel(op: OutboxOperation): string | null {
  const payload = (op.payload ?? {}) as Record<string, unknown>;
  const pick = (bag: unknown, field: string): string | null => {
    if (typeof bag !== "object" || bag === null) return null;
    const value = (bag as Record<string, unknown>)[field];
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  };

  const log = payload.log;
  if (log) {
    const name = pick(log, "sessionName");
    const date = pick(log, "date");
    if (name || date) return [date, name].filter(Boolean).join(" · ");
  }

  const metric = payload.metric;
  if (metric) {
    const date = pick(metric, "date");
    const weight = (metric as Record<string, unknown>).weightKg;
    if (date) return typeof weight === "number" ? `${date} · ${weight} kg` : date;
  }

  const entry = payload.entry;
  if (entry) {
    const date = pick(entry, "date");
    const slot = pick(entry, "slot");
    if (date) return [date, slot].filter(Boolean).join(" · ");
  }

  const routine = payload.routine;
  if (routine) {
    const name = pick(routine, "name");
    if (name) return name;
  }

  const input = payload.input;
  if (input) {
    const name = pick(input, "sessionName");
    const date = pick(input, "date");
    if (name || date) return [date, name].filter(Boolean).join(" · ");
  }

  return null;
}

export function OutboxPanel() {
  const status = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatusServerSnapshot);
  const queue = useSyncExternalStore(subscribeOutboxState, getOutboxSnapshot, getOutboxServerSnapshot);
  const [busy, setBusy] = useState(false);
  /** 哪一条正在等第二次点击（丢弃要两击）。null = 没有。 */
  const [armed, setArmed] = useState<string | null>(null);

  const failedOps = queue.operations.filter((op) => op.status === "failed");
  const pendingOps = queue.operations.filter((op) => op.status === "pending");

  async function retryPending(): Promise<void> {
    setBusy(true);
    try {
      await syncNow();
    } finally {
      setBusy(false);
    }
  }

  async function retryAllFailed(): Promise<void> {
    setBusy(true);
    try {
      await retryFailed();
    } finally {
      setBusy(false);
    }
  }

  if (pendingOps.length === 0 && failedOps.length === 0 && status.lastError === null) return null;

  return (
    <div className="space-y-3">
      {(pendingOps.length > 0 || status.lastError !== null) && (
        <section className="border border-line bg-surface p-4" data-outbox-panel>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold tracking-wide">
              待同步
              <span className="ml-2 font-mono text-[11px] text-muted" data-outbox-panel-pending>
                {pendingOps.length} 条
              </span>
            </h2>
            <button
              type="button"
              onClick={() => void retryPending()}
              disabled={busy || status.syncing}
              data-outbox-retry
              className="tap border border-accent/60 px-3 py-1 text-[12px] text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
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
      )}

      {failedOps.length > 0 && (
        <section className="border border-warn/50 bg-surface p-4" data-outbox-failed>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold tracking-wide">
              同步不了的
              <span className="ml-2 font-mono text-[11px] text-muted" data-outbox-failed-count>
                {failedOps.length} 条
              </span>
            </h2>
            <button
              type="button"
              onClick={() => void retryAllFailed()}
              disabled={busy || status.syncing}
              data-outbox-retry-failed
              className="tap border border-accent/60 px-3 py-1 text-[12px] text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
            >
              {busy || status.syncing ? "正在重试…" : "全部再试一次"}
            </button>
          </div>

          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            这几条云端明确不收（数据不合规、没有权限之类），再自动重试也不会好，
            所以停在这里等你决定。本机的记录都还在——这里压着的只是「还没送出去的那一步」。
          </p>

          {failedOps.length >= MAX_FAILED_WARN && (
            <p className="mt-2 text-[12px] leading-relaxed text-accent" data-outbox-failed-hint>
              已经攒到 {failedOps.length} 条了。失败项和排队项一样占队列容量（上限 200 条），
              建议先处理掉一些：能改的先改，改不动的再丢。
            </p>
          )}

          <ul className="mt-3 divide-y divide-line border-t border-line">
            {failedOps.map((op) => {
              const label = targetLabel(op);
              const copy = describeQueuedFailure(op.lastError);
              return (
                <li key={op.id} className="py-2.5" data-outbox-failed-item={op.kind}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[12.5px]">
                      {KIND_LABEL[op.kind]}
                      {label !== null && <span className="ml-2 text-muted">{label}</span>}
                    </span>
                    <span className="font-mono text-[10.5px] text-muted">
                      试了 {op.attempts} 次{op.failedAt ? ` · ${when(op.failedAt)} 起不再重试` : ""}
                    </span>
                  </div>

                  {/* 人话在前，原话收进 <details>（M4-8）：谁都能看懂发生了什么，要查的时候也查得到 */}
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink" data-failed-human>
                    {copy.human}
                  </p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{copy.hint}</p>

                  {copy.action === "sign-in" && (
                    <Link
                      href={ROUTES.login}
                      data-failed-signin
                      className="tap mt-2 inline-block border border-accent/60 px-2.5 py-1 text-[11.5px] text-accent transition-colors hover:bg-accent/10"
                    >
                      去登录
                    </Link>
                  )}

                  {op.lastError !== null && (
                    <details className="mt-1.5" data-failed-detail>
                      <summary className="cursor-pointer text-[11px] text-muted hover:text-ink">
                        看云端原文
                      </summary>
                      <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-muted">
                        {op.lastError}
                      </p>
                    </details>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        retryQueuedOperation(op.id);
                        void retryPending();
                      }}
                      disabled={busy || status.syncing}
                      data-outbox-retry-one
                      className="tap border border-line px-2.5 py-1 text-[11.5px] transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50"
                    >
                      重试这条
                    </button>
                    {armed === op.id ? (
                      // 两击确认（对齐饮食页的两击删除）：丢弃一次就真没了，不做原生弹窗
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-muted">确认丢弃？</span>
                        <button
                          type="button"
                          onClick={() => {
                            discardQueuedOperation(op.id);
                            setArmed(null);
                          }}
                          data-outbox-discard-confirm
                          className="tap border border-warn/60 px-2.5 py-1 text-[11.5px] text-warn transition-colors hover:bg-warn/10"
                        >
                          确认丢弃
                        </button>
                        <button
                          type="button"
                          onClick={() => setArmed(null)}
                          className="tap text-[11.5px] text-muted hover:text-ink"
                        >
                          取消
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setArmed(op.id)}
                        data-outbox-discard
                        className="tap border border-line px-2.5 py-1 text-[11.5px] text-muted transition-colors hover:border-warn/60 hover:text-warn"
                        title="放弃这条同步；本机记录不删，下次编辑会重新排队"
                      >
                        丢弃这条
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            「丢弃这条」只放弃同步这一步：这条记录在本机还在，之后你再编辑它，会重新排一条新的同步。
          </p>
        </section>
      )}
    </div>
  );
}
