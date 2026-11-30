"use client";

import Link from "next/link";

import { useCallback, useEffect, useState } from "react";

import type { BodyMetric, DietLogEntry, JournalStore, Routine, WorkoutLog } from "@/domain";

import { useJournalMode, type StoreCounts } from "@/features/account";
import { downloadText } from "@/lib/download";
import { ROUTES } from "@/lib/routes";

import { buildMigrationBackup, countJournal, withoutDemoRecords, type MigrationCounts } from "./migration-backup";
import {
  assessMigration,
  countTotal,
  describeCloud,
  describeStoreDiff,
  diffStores,
  idsOfLists,
  idsOfStore,
  lostLabels,
} from "./migration-guard";

/**
 * 登录后的「把本机记录搬到云端」（M3-4b 起步，M3-5 补完口径）。
 *
 * 规则先说清楚：
 *   · 只在**云端模式**且本机确实还有记录时出现；
 *   · **不搬演示数据**（`demo-` 前缀），它们是给所有新用户看的样板；
 *   · 搬之前**先自动落一份备份文件**（`exercise-backup-before-migrate-<日期>.json`）；
 *   · 搬是**替换**不是追加（`importJournalText` 先清后写）：所以先读云端现状，
 *     **云端非空时必须二次确认**，读不到云端就不搬——宁可不做，也不悄悄清空别人的记录；
 *   · 搬的是「复制」，本机原样保留。
 */

/** 云端四张表的完整清单：既要数条数，也要能说出「会没掉的那几条叫什么」 */
interface CloudLists {
  workouts: WorkoutLog[];
  dietEntries: DietLogEntry[];
  bodyMetrics: BodyMetric[];
  routines: Routine[];
}

export function MigrateToCloud() {
  const { ready, mode, migrate } = useJournalMode();
  const [store, setStore] = useState<JournalStore | null>(null);
  const [cloud, setCloud] = useState<MigrationCounts | null>(null);
  const [cloudLists, setCloudLists] = useState<CloudLists | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const [done, setDone] = useState<StoreCounts | null>(null);
  const [backupName, setBackupName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const probeCloud = useCallback(async () => {
    setProbing(true);
    setCloudError(null);
    try {
      const { getJournalAdapter } = await import("@/data/adapters");
      const adapter = getJournalAdapter();
      const [workouts, dietEntries, bodyMetrics, routines] = await Promise.all([
        adapter.listWorkouts(),
        adapter.listDietEntries(),
        adapter.listBodyMetrics(),
        adapter.listRoutines(),
      ]);
      setCloud({
        workouts: workouts.length,
        dietEntries: dietEntries.length,
        bodyMetrics: bodyMetrics.length,
        routines: routines.length,
      });
      setCloudLists({
        workouts: Array.from(workouts),
        dietEntries: Array.from(dietEntries),
        bodyMetrics: Array.from(bodyMetrics),
        routines: Array.from(routines),
      });
    } catch (cause) {
      setCloud(null);
      setCloudLists(null);
      setCloudError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    if (!ready || mode !== "remote") return;
    let alive = true;
    void (async () => {
      const { getJournalStore } = await import("@/data/repositories/journal.local");
      const loaded = await getJournalStore();
      if (alive) setStore(loaded);
    })();
    void probeCloud();
    return () => {
      alive = false;
    };
  }, [ready, mode, probeCloud]);

  if (!ready || mode !== "remote") return null;

  if (done) {
    const total = done.workouts + done.dietEntries + done.bodyMetrics + done.routines;
    return (
      <section
        data-migrate-done={total}
        className="border border-line/70 border-l-2 border-l-accent bg-accent/[0.04] p-4 text-[12px] leading-relaxed text-muted"
      >
        已经带了 <span className="text-text">{total}</span> 条上去（训练 {done.workouts} · 饮食{" "}
        {done.dietEntries} · 体重 {done.bodyMetrics} · 计划 {done.routines}）。本机这份仍然留着，可以当备份。
        {backupName && (
          <span data-migrate-backup={backupName} className="mt-1 block">
            搬之前已经存了一份备份：<span className="text-text">{backupName}</span>
          </span>
        )}
      </section>
    );
  }

  if (!store) return null;
  const movable = withoutDemoRecords(store);
  const local = countJournal(movable);
  const localTotal = countTotal(local);
  if (localTotal === 0) return null;

  // 云端与「要搬的那份」逐条对 id：只数总数分不清「同一批」还是「完全不同」
  const diff = cloudLists ? diffStores(idsOfLists(cloudLists), idsOfStore(movable)) : null;
  const lost = cloudLists ? lostLabels(cloudLists, idsOfStore(movable)) : [];

  const runMigrate = () => {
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
  };

  const buttonClass =
    "border px-3 py-1.5 text-[12px] transition-colors disabled:opacity-60";

  // 读不到云端：fail closed，不给「继续」的入口
  if (cloudError) {
    return (
      <section
        data-migrate-cloud-error
        className="border border-line/70 border-l-2 border-l-danger bg-danger/[0.04] p-4 text-[12px] leading-relaxed text-muted"
      >
        <span className="text-text">先不搬：读不到云端的现状。</span>
        <span className="mt-1 block">{cloudError}</span>
        <span className="mt-1 block">
          搬家是「替换」不是「追加」——不知道云端有什么就动手，可能把别的设备记的东西清掉。网络好了再试。
        </span>
        <button
          type="button"
          data-migrate-reprobe
          onClick={() => void probeCloud()}
          disabled={probing}
          className="mt-3 border border-accent/60 px-3 py-1.5 text-[12px] text-accent transition-colors hover:bg-accent/10 disabled:opacity-60"
        >
          {probing ? "正在重试…" : "再读一次"}
        </button>
      </section>
    );
  }

  if (cloud === null) {
    return (
      <section className="border border-line/70 bg-surface/40 p-4 text-[12px] text-muted" data-migrate-loading>
        正在读云端现状…
      </section>
    );
  }

  const view = assessMigration(local, cloud);

  // 云端非空：必须二次确认，且说清「替换」的后果
  if (view.kind === "replace") {
    return (
      <section
        data-migrate-conflict={view.cloudTotal}
        className="border border-line/70 border-l-2 border-l-danger bg-danger/[0.05] p-4"
      >
        <p className="text-[13px] text-text">
          云端已经有 <span className="text-danger">{view.cloudTotal}</span> 条记录（{describeCloud(cloud)}）。
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">
          这台设备上还有 {view.localTotal} 条（{describeCloud(local)}）。搬家是<span className="text-text">替换</span>：
          搬过去之后，云端会只剩这 {localTotal} 条——<span className="text-text">另一台设备记的东西会没掉</span>。
        </p>
        {diff && (
          <p data-migrate-diff={diff.existingOnly} className="mt-1 text-[12px] leading-relaxed text-muted">
            逐条比过：{describeStoreDiff(diff)}。
          </p>
        )}
        {lost.length > 0 && (
          <details data-migrate-lost className="mt-1 text-[12px] leading-relaxed text-muted">
            <summary className="cursor-pointer text-accent">看会没掉的那几条</summary>
            <ul className="mt-1 space-y-0.5 pl-4">
              {lost.map((label) => (
                <li key={label} className="list-disc">
                  {label}
                </li>
              ))}
              {(diff?.existingOnly ?? 0) > lost.length && (
                <li className="list-none text-muted">…只列前 {lost.length} 条</li>
              )}
            </ul>
          </details>
        )}
        <p className="mt-1 text-[12px] leading-relaxed text-muted">
          如果那些记录你要留着，别在这里搬；先用「数据与备份」把两边各导一份出来再说。
        </p>
        <p className="mt-2 text-[12px] leading-relaxed">
          <Link
            href={ROUTES.journalData}
            data-migrate-open-data
            className="text-accent underline underline-offset-2 transition-colors hover:text-accent-strong"
          >
            先去数据页把云端这份导出来 →
          </Link>
          <span className="ml-2 text-muted">
            （现在已是云端模式，数据页导出的就是云端那份；导完再回来搬也不迟）
          </span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {armed ? (
            <>
              <button
                type="button"
                data-migrate-replace-confirm
                disabled={busy}
                onClick={runMigrate}
                className={`${buttonClass} border-danger/60 text-danger hover:bg-danger/10`}
              >
                {busy ? "搬运中…" : `确认替换：云端只留这 ${localTotal} 条`}
              </button>
              <button
                type="button"
                data-migrate-replace-cancel
                disabled={busy}
                onClick={() => setArmed(false)}
                className={`${buttonClass} border-line text-muted hover:text-text`}
              >
                取消
              </button>
            </>
          ) : (
            <button
              type="button"
              data-migrate-replace
              onClick={() => setArmed(true)}
              className={`${buttonClass} border-line text-muted hover:border-danger/60 hover:text-danger`}
            >
              我知道会替换，继续
            </button>
          )}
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

  // 云端是空的：一键搬，没有任何东西会被覆盖
  return (
    <section
      data-migrate-cloud={0}
      className="border border-line/70 border-l-2 border-l-accent bg-accent/[0.04] p-4"
    >
      <p className="text-[13px] text-text">
        本机还有 <span className="text-accent">{localTotal}</span> 条记录（{describeCloud(local)}）。
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">
        现在用的是云端模式，这些记录还在这台浏览器里。云端目前是空的，可以直接带上去。演示数据不会带——那是给所有人看的样板。
        点下去会<span className="text-text">先把这 {localTotal} 条存成一个备份文件</span>再开始搬；本机这份也一直保留。
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-migrate-start
          disabled={busy}
          onClick={runMigrate}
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
