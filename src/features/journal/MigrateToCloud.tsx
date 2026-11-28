"use client";

import { useEffect, useState } from "react";

import type { JournalStore } from "@/domain";

import {
  countRecords,
  totalRecords,
  useJournalMode,
  type StoreCounts,
} from "@/features/account";

/**
 * 登录后的「把本机记录搬到云端」（M3-4b）。
 *
 * 规则先说清楚：
 *   · 只在**云端模式**且本机确实还有记录时出现；
 *   · **不搬演示数据**（`demo-` 前缀），它们是给所有新用户看的样板；
 *   · 搬的是「复制」，本机原样保留——网页端清过缓存就找不回来了，
 *     所以搬完也提示「本机这份可以留着当备份」；
 *   · 一步确认，不做两步：这不是覆盖性操作，最坏结果是云端多一份同样的记录，
 *     再搬一次也只会覆盖同名 id（`importJournalText` 的语义）。
 */
export function MigrateToCloud() {
  const { ready, mode, migrate } = useJournalMode();
  const [counts, setCounts] = useState<StoreCounts | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<StoreCounts | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || mode !== "remote") return;
    let alive = true;
    void (async () => {
      const { getJournalStore } = await import("@/data/repositories/journal.local");
      const store: JournalStore = await getJournalStore();
      const only = (record: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(record).filter(([id]) => !id.startsWith("demo-")));
      if (!alive) return;
      setCounts(
        countRecords({
          ...store,
          workouts: only(store.workouts),
          dietEntries: only(store.dietEntries),
          bodyMetrics: only(store.bodyMetrics),
          routines: only(store.routines),
        } as JournalStore),
      );
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode]);

  if (!ready || mode !== "remote") return null;
  if (done) {
    return (
      <section
        data-migrate-done={totalRecords(done)}
        className="border border-line/70 border-l-2 border-l-accent bg-accent/[0.04] p-4 text-[12px] leading-relaxed text-muted"
      >
        已经带了 <span className="text-text">{totalRecords(done)}</span> 条上去（训练 {done.workouts} · 饮食{" "}
        {done.dietEntries} · 体重 {done.bodyMetrics} · 计划 {done.routines}）。本机这份仍然留着，可以当备份。
      </section>
    );
  }

  const total = counts ? totalRecords(counts) : 0;
  if (counts === null || total === 0) return null;

  return (
    <section className="border border-line/70 border-l-2 border-l-accent bg-accent/[0.04] p-4">
      <p className="text-[13px] text-text">
        本机还有 <span className="text-accent">{total}</span> 条记录（训练 {counts.workouts} · 饮食{" "}
        {counts.dietEntries} · 体重 {counts.bodyMetrics} · 计划 {counts.routines}）。
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">
        现在用的是云端模式，这些记录还在这台浏览器里。要带上去吗？演示数据不会带——那是给所有人看的样板。
        搬完本机这份仍然保留，可以当备份。
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-migrate-start
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            void migrate()
              .then((result) => setDone(result))
              .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
              .finally(() => setBusy(false));
          }}
          className="border border-accent/60 px-3 py-1.5 text-[12px] text-accent transition-colors hover:bg-accent/10 disabled:opacity-60"
        >
          {busy ? "搬运中…" : "带到云端"}
        </button>
        {error && (
          <span data-migrate-error className="text-[12px] text-danger">
            没搬成功：{error}
          </span>
        )}
      </div>
    </section>
  );
}
