"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { getSyncStatus, subscribeSyncStatus } from "@/data/sync/sync-engine";
import { useJournalMode } from "@/features/account";
import { downloadText } from "@/lib/download";
import {
  SLOW_THRESHOLDS_MS,
  resetTelemetry,
  setTelemetryEnabled,
  snapshotTelemetry,
  subscribeTelemetry,
  type SpanKind,
} from "@/lib/telemetry";

import { buildDiagnosticsReport, diagnosticsFileName, serializeDiagnosticsReport } from "./report";

/**
 * `/diagnostics` 面板（M5-4）。
 *
 * 三条设计上的取舍：
 *  ① **只读内存**：读数来自 `src/lib/telemetry.ts` 的环缓冲，刷新即清空、不写 localStorage。
 *     遥测本身要足够便宜，不能为了「看性能」先付出一次存储写入。
 *  ② **先给结论再给明细**：聚合表按 p95 倒序，一眼看出「哪一步最慢」；
 *     再往下才是最近 20 次调用与错误。排查时不需要自己算。
 *  ③ **导出的是 JSON 而不是截图**：能贴、能留档、能跟两次导出对比。
 *     里面没有训练/饮食/体重的任何内容，只有操作名与耗时。
 */

const KIND_LABEL: Record<SpanKind, string> = {
  read: "读取",
  write: "写入",
  auth: "鉴权",
  sync: "同步",
  transfer: "导入导出",
  ui: "界面",
};

function clock(value: string | number): string {
  const at = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(at)) return "--:--:--";
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(
    d.getSeconds(),
  ).padStart(2, "0")}`;
}

function ms(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`;
}

export function DiagnosticsPanel() {
  const snapshot = useSyncExternalStore(subscribeTelemetry, snapshotTelemetry, snapshotTelemetry);
  const sync = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
  const mode = useJournalMode();

  const [buildId, setBuildId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setBuildId(process.env.NEXT_PUBLIC_BUILD_ID ?? "dev");
  }, []);

  const empty = snapshot.spans.length === 0 && snapshot.errors.length === 0;

  function exportReport(): void {
    const report = buildDiagnosticsReport(snapshot, {
      buildId,
      mode: mode.ready ? (mode.isRemote ? "remote" : "local") : "unknown",
      url: typeof window === "undefined" ? null : window.location.href,
      userAgent: typeof navigator === "undefined" ? null : navigator.userAgent,
    });
    downloadText(serializeDiagnosticsReport(report), diagnosticsFileName(report.at), "application/json");
    setNotice("诊断包已下载——里面只有操作名和耗时，没有你的记录内容。");
  }

  function clearReadings(): void {
    resetTelemetry();
    setNotice("读数已清空（只清这一页的内存，不动任何记录）。");
  }

  function toggleRecording(): void {
    setTelemetryEnabled(!snapshot.enabled);
    setNotice(snapshot.enabled ? "已暂停记录。恢复正常后继续累计。" : "已恢复记录。");
  }

  return (
    <div className="mt-6 space-y-8" data-diagnostics>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-line px-4 py-3">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted">当前模式</p>
          <p className="mt-1 text-[13px] text-ink" data-diagnostics-mode>
            {!mode.ready ? "判定中…" : mode.isRemote ? "云端（Supabase）" : "本机（localStorage）"}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {mode.isRemote ? (mode.email ?? "已登录") : "没登录也能记，数据只在这台浏览器"}
          </p>
        </div>

        <div className="border border-line px-4 py-3">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted">同步队列</p>
          <p className="mt-1 text-[13px] text-ink">
            {mode.isRemote ? `待同步 ${sync.pending} · 失败 ${sync.failed}` : "本机模式不排队"}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            {sync.syncing ? "正在重放…" : sync.lastError ? `上次出错：${sync.lastError}` : "没有排队就没有重放"}
          </p>
        </div>

        <div className="border border-line px-4 py-3">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted">遥测</p>
          <p className="mt-1 text-[13px] text-ink">{snapshot.enabled ? "记录中" : "已暂停"}</p>
          <p className="mt-1 text-[11px] text-muted">
            {snapshot.spans.length} 次调用 · {snapshot.errors.length} 条错误（只在本页内存）
          </p>
        </div>

        <div className="border border-line px-4 py-3">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted">构建</p>
          <p className="mt-1 font-mono text-[13px] text-ink">{buildId ?? "…"}</p>
          <p className="mt-1 text-[11px] text-muted">导出诊断包时会带上，便于对照线上版本</p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={exportReport}
          data-diagnostics-export
          className="border border-accent bg-accent/10 px-3 py-2 text-[12px] text-accent transition-colors hover:bg-accent/20"
        >
          导出诊断包（JSON）
        </button>
        <button
          type="button"
          onClick={toggleRecording}
          data-diagnostics-toggle
          className="border border-line px-3 py-2 text-[12px] text-muted transition-colors hover:text-ink"
        >
          {snapshot.enabled ? "暂停记录" : "恢复记录"}
        </button>
        <button
          type="button"
          onClick={clearReadings}
          data-diagnostics-reset
          className="border border-line px-3 py-2 text-[12px] text-muted transition-colors hover:text-ink"
        >
          清空读数
        </button>
        <p className="text-[11px] text-muted" role="status" aria-live="polite" data-diagnostics-notice>
          {notice ?? "遥测只留内存，刷新即清空；不含任何记录内容。"}
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-[13px] uppercase tracking-[0.14em] text-muted">最慢的几步（按 p95 倒序）</h2>
        {empty ? (
          <p className="border border-dashed border-line px-4 py-8 text-center text-[12px] text-muted" data-diagnostics-empty>
            还没有读数——去日志页翻一次列表或记一笔，再回到这里。
          </p>
        ) : (
          <div className="overflow-x-auto border border-line">
            <table className="w-full min-w-[42rem] border-collapse" data-diagnostics-aggregates>
              <caption className="px-3 py-2 text-left text-[11px] text-muted">
                按「类别 + 操作」聚合。p95 是最近 {snapshot.spans.length} 次调用里的第 95 百分位；
                错误率 = 出错次数 ÷ 调用次数。
              </caption>
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className="px-3 py-2 text-[11px] font-normal text-muted">类别</th>
                  <th scope="col" className="px-3 py-2 text-[11px] font-normal text-muted">操作</th>
                  <th scope="col" className="px-3 py-2 text-right text-[11px] font-normal text-muted">次数</th>
                  <th scope="col" className="px-3 py-2 text-right text-[11px] font-normal text-muted">错误</th>
                  <th scope="col" className="px-3 py-2 text-right text-[11px] font-normal text-muted">p50</th>
                  <th scope="col" className="px-3 py-2 text-right text-[11px] font-normal text-muted">p95</th>
                  <th scope="col" className="px-3 py-2 text-right text-[11px] font-normal text-muted">最大</th>
                  <th scope="col" className="px-3 py-2 text-right text-[11px] font-normal text-muted">错误率</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.aggregates.slice(0, 30).map((row) => (
                  <tr key={`${row.kind}:${row.label}`} className="border-b border-line/60 last:border-0">
                    <td className="px-3 py-2 text-[11px] text-muted">{KIND_LABEL[row.kind]}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-ink">{row.label}</td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-ink">{row.count}</td>
                    <td className={`px-3 py-2 text-right font-mono text-[11px] ${row.errors > 0 ? "text-accent" : "text-muted"}`}>
                      {row.errors}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-muted">{ms(row.p50)}</td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-ink">{ms(row.p95)}</td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-muted">{ms(row.max)}</td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-muted">
                      {(row.errorRate * 100).toFixed(0)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] leading-relaxed text-muted">
          慢的判据：读取 &gt; {SLOW_THRESHOLDS_MS.read} ms、写入 &gt; {SLOW_THRESHOLDS_MS.write} ms、鉴权 &gt;{" "}
          {SLOW_THRESHOLDS_MS.auth} ms、同步 &gt; {SLOW_THRESHOLDS_MS.sync} ms、导入导出 &gt;{" "}
          {SLOW_THRESHOLDS_MS.transfer} ms、界面 &gt; {SLOW_THRESHOLDS_MS.ui} ms。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-[13px] uppercase tracking-[0.14em] text-muted">最近 20 次调用</h2>
        {snapshot.spans.length === 0 ? (
          <p className="text-[12px] text-muted">还没有调用记录。</p>
        ) : (
          <ol className="divide-y divide-line border-y border-line" data-diagnostics-spans>
            {[...snapshot.spans]
              .reverse()
              .slice(0, 20)
              .map((span) => (
                <li key={span.seq} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-1 py-2">
                  <span className="font-mono text-[11px] text-muted">{clock(span.at)}</span>
                  <span className="text-[11px] text-muted">{KIND_LABEL[span.kind]}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink">{span.label}</span>
                  {span.rows !== undefined ? (
                    <span className="font-mono text-[11px] text-muted">{span.rows} 条</span>
                  ) : null}
                  <span className={`font-mono text-[11px] ${span.ok ? "text-muted" : "text-accent"}`}>
                    {ms(span.ms)}
                  </span>
                  {span.slow ? (
                    <span className="border border-accent/50 px-1.5 py-0.5 text-[10px] text-accent">慢</span>
                  ) : null}
                  {!span.ok ? (
                    <span className="border border-accent/50 px-1.5 py-0.5 text-[10px] text-accent">失败</span>
                  ) : null}
                </li>
              ))}
          </ol>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-[13px] uppercase tracking-[0.14em] text-muted">最近 10 条错误</h2>
        {snapshot.errors.length === 0 ? (
          <p className="text-[12px] text-muted">没有错误——这是好事，但别因此以为永远不会出。</p>
        ) : (
          <ul className="space-y-2" data-diagnostics-errors>
            {[...snapshot.errors]
              .reverse()
              .slice(0, 10)
              .map((error) => (
                <li key={error.seq} className="border border-line px-3 py-2">
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="font-mono text-[11px] text-muted">{clock(error.at)}</span>
                    <span className="font-mono text-[11px] text-ink">{error.label}</span>
                    {error.code ? (
                      <span className="border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">
                        code {error.code}
                      </span>
                    ) : null}
                    {error.status ? (
                      <span className="border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">
                        HTTP {error.status}
                      </span>
                    ) : null}
                    {error.count > 1 ? (
                      <span className="text-[10px] text-accent">×{error.count}</span>
                    ) : null}
                  </p>
                  <p className="mt-1 break-words text-[11px] leading-relaxed text-muted">{error.message}</p>
                  {error.hint ? (
                    <p className="mt-1 break-words text-[10px] leading-relaxed text-muted">提示：{error.hint}</p>
                  ) : null}
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}
