"use client";

import { useEffect, useState } from "react";

import type { JournalStore } from "@/domain";

import { useJournalMode, type StoreCounts } from "@/features/account";
import { downloadText } from "@/lib/download";

import { buildMigrationBackup, countJournal, withoutDemoRecords } from "./migration-backup";

/**
 * 登录后的「把本机记录搬到云端」（M3-4b）。
 *
 * 规则先说清楚：
 *   · 只在**云端模式**且本机确实还有记录时出现；
 *   · **不搬演示数据**（`demo-` 前缀），它们是给所有新用户看的样板；
 *   · 搬之前**先自动存一份备份**（M3-5 的施工图要求）。以前这里只写「本机这份还在，
 *     可以当备份」——那是话，不是文件；真出事时（云端中途拒绝、用户随后清了缓存）
 *     手里什么都没有。现在点下去先落一个 `exercise-backup-before-migrate-<日期>.json`，
 *     格式与 `/journal/data` 导出的 journal.json 相同，能直接导回来；
 *   · 搬的是「复制」，本机原样保留；
 *   · 一步确认，不做两步：这不是覆盖性操作，最坏结果是云端多一份同样的记录，
 *     再搬一次也只会覆盖同名 id（`importJournalText` 的语义）。
 */
export function MigrateToCloud() {
  const { ready, mode, migrate } = useJournalMode();
  const [store, setStore] = useState<JournalStore | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<StoreCounts | null>(null);
  const [backupName, setBackupName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || mode !== "remote") return;
    let alive = true;
    void (async () => {
      const { getJournalStore } = await import("@/data/repositories/journal.local");
      const loaded = await getJournalStore();
      if (alive) setStore(loaded);
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode]);

  if (!ready || mode !== "remote") return null;
  if (done) {
    return (
      <section
        data-migrate-done={done.workouts + done.dietEntries + done.bodyMetrics + done.routines}
        className="border border-line/70 border-l-2 border-l-accent bg-accent/[0.04] p-4 text-[12px] leading-relaxed text-muted"
      >
        已经带了 <span className="text-text">{done.workouts + done.dietEntries + done.bodyMetrics + done.routines}</span>{" "}
        条上去（训练 {done.workouts} · 饮食 {done.dietEntries} · 体重 {done.bodyMetrics} · 计划 {done.routines}）。
        本机这份仍然留着，可以当备份。
        {backupName && (
          <span data-migrate-backup={backupName} className="mt-1 block">
            搬之前已经存了一份备份：<span className="text-text">{backupName}</span>
          </span>
        )}
      </section>
    );
  }

  const counts = store ? countJournal(withoutDemoRecords(store)) : null;
  const total = counts ? counts.workouts + counts.dietEntries + counts.bodyMetrics + counts.routines : 0;
  if (!store || counts === null || total === 0) return null;

  return (
    <section className="border border-line/70 border-l-2 border-l-accent bg-accent/[0.04] p-4">
      <p className="text-[13px] text-text">
        本机还有 <span className="text-accent">{total}</span> 条记录（训练 {counts.workouts} · 饮食{" "}
        {counts.dietEntries} · 体重 {counts.bodyMetrics} · 计划 {counts.routines}）。
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">
        现在用的是云端模式，这些记录还在这台浏览器里。要带上去吗？演示数据不会带——那是给所有人看的样板。
        点下去会<span className="text-text">先把这 {total} 条存成一个备份文件</span>再开始搬；本机这份也一直保留。
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-migrate-start
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            try {
              // 顺序很重要：先落盘备份，再动云端。备份生成失败就不搬。
              const backup = buildMigrationBackup(store, new Date());
              downloadText(backup.text, backup.fileName, "application/json");
              setBackupName(backup.fileName);
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : String(cause));
              setBusy(false);
              return;
            }
            void migrate()
              .then((result) => setDone(result))
              .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
              .finally(() => setBusy(false));
          }}
          className="border border-accent/60 px-3 py-1.5 text-[12px] text-accent transition-colors hover:bg-accent/10 disabled:opacity-60"
        >
          {busy ? "搬运中…" : "带到云端"}
        </button>
        {backupName && !error && (
          <span data-migrate-backup={backupName} className="text-[12px] text-muted">
            备份已存：{backupName}
          </span>
        )}
        {error && (
          <span data-migrate-error className="text-[12px] text-danger">
            没搬成功：{error}
          </span>
        )}
      </div>
    </section>
  );
}
