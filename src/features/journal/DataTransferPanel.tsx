"use client";

import { useEffect, useRef, useState } from "react";
import {
  exportJournalCsv,
  exportJournalText,
  getLegacyBackupInfo,
  importJournalText,
  mergeJournalText,
  previewJournalImport,
  type ImportMergeSummary,
  type ImportSummary,
  type JournalImportPreview,
} from "@/data/repositories/journal";
import { deleteEverything, useJournalMode } from "@/features/account";
import { downloadText as download } from "@/lib/download";
import { SectionTitle, formatDate } from "./Parts";
import { describeStoreDiff, diffStores, idsOfLists, idsOfStore, lostLabels, type StoreDiff } from "./migration-guard";

/**
 * 数据与备份（M2-5）：把 localStorage 里的日志带走、带回来。
 *
 * 为什么这个页比"加个下载按钮"复杂：
 *   · 导出容易，**导入才是危险的那一半**——它会覆盖用户现有的全部记录，
 *     所以必须"先解析 → 让用户看清条数 → 再两步确认 → 才写"；
 *   · 本地存储没有回收站：清空、导入都是不可逆操作，界面上不许有"一键爽"的按钮。
 */

const today = () => new Date().toISOString().slice(0, 10);

const countLine = (counts: { workouts: number; dietEntries: number; bodyMetrics: number; routines: number }) =>
  `训练 ${counts.workouts} 条 · 饮食 ${counts.dietEntries} 条 · 体重 ${counts.bodyMetrics} 条 · 计划 ${counts.routines} 份`;

export function DataTransferPanel() {
  const { mode } = useJournalMode();
  const [busy, setBusy] = useState<null | "json" | "workouts" | "sets" | "body" | "import" | "clear">(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [preview, setPreview] = useState<JournalImportPreview | null>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  // 与现有记录逐条对 id：说清「这次导入会覆盖多少、丢多少」
  const [importDiff, setImportDiff] = useState<StoreDiff | null>(null);
  const [diffNote, setDiffNote] = useState<string | null>(null);
  const [importLost, setImportLost] = useState<readonly string[]>([]);
  // 导入方式（docs/17 #14）：默认「替换」——危险的那种必须默认被看见，合并是主动选的
  // 注意别叫 mode：上面 `const { mode } = useJournalMode()` 已经占了那个名字（本机/云端）
  const [importMode, setImportMode] = useState<"replace" | "merge">("replace");
  const [armed, setArmed] = useState(false); // 导入的两步确认
  const [clearArmed, setClearArmed] = useState(false);

  const [backup, setBackup] = useState<{ exists: boolean; at: string | null; expiresAt: string | null } | null>(null);
  // 挂载完成标记：SSR 出来的 <input type=file> 在 hydration 之前没有 React 的事件处理，
  // 那时塞文件进去会静默丢掉。e2e 靠这个 data-* 等组件真的"活过来"再操作。
  const [hydrated, setHydrated] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    let alive = true;
    void getLegacyBackupInfo().then((info) => {
      if (alive) setBackup(info);
    });
    return () => {
      alive = false;
    };
  }, []);

  const runExport = async (kind: "json" | "workouts" | "sets" | "body") => {
    setBusy(kind);
    setError(null);
    setNote(null);
    try {
      if (kind === "json") {
        const text = await exportJournalText();
        download(text, `exercise-journal-${today()}.json`, "application/json");
        setNote("导出了 journal.json（含版本号与各表条数）。");
      } else {
        const text = await exportJournalCsv(kind);
        const stem = kind === "workouts" ? "workouts" : kind === "sets" ? "sets" : "body";
        download(text, `exercise-${stem}-${today()}.csv`, "text/csv;charset=utf-8");
        setNote(
          kind === "workouts"
            ? "导出了训练总表 CSV（一行一次训练，含总容量）。"
            : kind === "sets"
              ? "导出了组次明细 CSV（一行一组，方便自己做透视）。"
              : "导出了体重 CSV。",
        );
      }
    } catch {
      setError("导出没成功：浏览器不让读本地存储（无痕模式或站点数据被禁用）。");
    } finally {
      setBusy(null);
    }
  };

  const onPickFile = async (file: File | null | undefined) => {
    setError(null);
    setNote(null);
    setArmed(false);
    setPreview(null);
    setPendingText(null);
    setImportDiff(null);
    setImportLost([]);
    setDiffNote(null);
    if (!file) return;
    const text = await file.text();
    const result = await previewJournalImport(text);
    setPreview(result);
    if (result.ok) {
      setPendingText(text);
      // 导入 = 先清后写 = 替换。只报「文件里有 12 条」不够，要说清会覆盖多少、丢多少。
      try {
        const { parseJournalFile } = await import("@/data/storage/journal-transfer");
        const parsed = parseJournalFile(text);
        if (parsed.ok) {
          const { getJournalAdapter } = await import("@/data/adapters");
          const adapter = getJournalAdapter();
          const [workouts, dietEntries, bodyMetrics, routines] = await Promise.all([
            adapter.listWorkouts(),
            adapter.listDietEntries(),
            adapter.listBodyMetrics(),
            adapter.listRoutines(),
          ]);
          const lost = lostLabels({ workouts, dietEntries, bodyMetrics, routines }, idsOfStore(parsed.store));
          setImportDiff(diffStores(idsOfLists({ workouts, dietEntries, bodyMetrics, routines }), idsOfStore(parsed.store)));
          setImportLost(lost);
        }
      } catch {
        // 对比只是「多说一句」，算不出来不挡导入；但也**不许静默**——
        // 不显示对比会让人以为「没有损失」，那比不对比更危险。
        setImportDiff(null);
        setDiffNote("没法逐条对比（读不到现有记录），但导入还是会覆盖现有全部记录。");
      }
    }
  };

  const doImport = async () => {
    if (!pendingText) return;
    // 合并只加不删（同号替换），所以不需要第二步确认；替换是覆盖式的，必须两步
    if (importMode === "replace" && !armed) {
      setArmed(true);
      return;
    }
    setBusy("import");
    setError(null);
    const result: ImportSummary | ImportMergeSummary =
      importMode === "merge" ? await mergeJournalText(pendingText) : await importJournalText(pendingText);
    setBusy(null);
    setArmed(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNote(
      importMode === "merge" && "summary" in result
        ? `合并完成：${result.summary}${
            result.skipped.length > 0 ? ` 跳过 ${result.skipped.length} 类不完整条目，见下方说明。` : " 没有跳过任何条目。"
          }`
        : `导入完成：${countLine(result.counts)}（来自 v${result.fromVersion}）。${
            result.skipped.length > 0 ? `跳过 ${result.skipped.length} 类不完整条目，见下方说明。` : "没有跳过任何条目。"
          }`,
    );
    setPreview(null);
    setPendingText(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const doClear = async () => {
    if (!clearArmed) {
      setClearArmed(true);
      return;
    }
    setBusy("clear");
    try {
      const { remote, cleared } = await deleteEverything();
      setNote(
        remote
          ? `已删除 ${cleared} 条本机记录，并清空云端日志。刷新后两边都是空的。`
          : `已删除 ${cleared} 条本机记录（示例数据不会自动回来，刷新后仍是空的）。`,
      );
    } catch (cause: unknown) {
      setNote(`没删干净：${cause instanceof Error ? cause.message : String(cause)}。先检查网络再试一次。`);
    } finally {
      setBusy(null);
      setClearArmed(false);
    }
  };

  return (
    <div className="mt-8" data-hydrated={hydrated ? "true" : "false"}>
      <div className="border border-line p-5">
        <SectionTitle index="01" label="导出" en="Export" aside="JSON 可再导入；CSV 是给人看的" />
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void runExport("json")}
            disabled={busy !== null}
            className="border border-accent bg-accent px-3 py-1.5 text-[12px] font-bold text-[rgb(var(--accent-ink))] disabled:opacity-60"
          >
            {busy === "json" ? "打包中…" : "下载 journal.json"}
          </button>
          <button
            type="button"
            onClick={() => void runExport("workouts")}
            disabled={busy !== null}
            className="border border-line px-3 py-1.5 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-60"
          >
            训练 CSV
          </button>
          <button
            type="button"
            onClick={() => void runExport("sets")}
            disabled={busy !== null}
            className="border border-line px-3 py-1.5 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-60"
          >
            组次 CSV
          </button>
          <button
            type="button"
            onClick={() => void runExport("body")}
            disabled={busy !== null}
            className="border border-line px-3 py-1.5 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-60"
          >
            体重 CSV
          </button>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          CSV 前面带了 BOM、字段含逗号时加了引号，Excel 直接打开不乱码也不串列。JSON 是「能导回来的那一份」。
        </p>
      </div>

      <div className="mt-6 border border-line p-5">
        <SectionTitle
          index="02"
          label="导入"
          en="Import"
          aside={importMode === "merge" ? "只加不删" : "会替换当前全部记录"}
        />
        {/* 原生 file input 在深色底上会露出浏览器的浅色控件，所以把它藏起来、用 label 当按钮。
            e2e 仍然按 `input[type=file]` 定位（`sr-only` 不影响 setInputFiles）。 */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label
            className="cursor-pointer border border-accent/50 px-3 py-1.5 text-[12px] text-accent transition-colors hover:border-accent hover:bg-accent hover:text-[rgb(var(--accent-ink))]"
            data-import-pick
          >
            选一个备份文件…
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void onPickFile(e.target.files?.[0])}
              className="sr-only"
            />
          </label>
          <span className="text-[11px] text-muted">只认本站导出的 .json（`format: exercise.journal`）</span>
        </div>

        {preview && !preview.ok && (
          <p
            role="alert"
            data-import-error
            className="mt-3 border-l-2 border-[rgb(var(--danger))] bg-[rgb(var(--danger))]/10 px-3 py-2 text-[12px] leading-relaxed text-[rgb(var(--danger))]"
          >
            {preview.error}
          </p>
        )}

        {preview && preview.ok && (
          <div className="mt-4 border border-line-strong/60 p-4">
            <p className="text-[12px] text-text">
              读到：<span className="font-mono">{countLine(preview.counts)}</span>
              <span className="ml-2 text-muted">（文件版本 v{preview.fromVersion}）</span>
            </p>
            {preview.skipped.length > 0 ? (
              <ul className="mt-2 space-y-1 text-[12px] leading-relaxed text-[rgb(var(--warn))]">
                {preview.skipped.map((line) => (
                  <li key={line}>跳过：{line}</li>
                ))}
                <li className="text-muted">缺字段的条目不会写进来；想救回来就把文件改对再导一次。</li>
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-muted">没有跳过任何条目。</p>
            )}
            {diffNote && (
              <p data-import-diff-note className="mt-2 text-[12px] leading-relaxed text-[rgb(var(--warn))]">
                {diffNote}
              </p>
            )}

            {/*
              两种模式（docs/17 #14）：
              「替换」是本来的语义（先清后写），「合并」只把文件里多出来的并进来。
              默认仍然是替换——它是危险的那种，必须让人先看见。
            */}
            <fieldset data-import-mode={importMode} className="mt-3 border-t border-line pt-3">
              <legend className="sr-only">导入方式</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-[12px]">
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="import-mode"
                    value="replace"
                    checked={importMode === "replace"}
                    onChange={() => {
                      setImportMode("replace");
                      setArmed(false);
                    }}
                    data-import-mode-replace
                  />
                  <span className="text-text">替换全部</span>
                  <span className="text-muted">（先清空，再写文件里这份）</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="import-mode"
                    value="merge"
                    checked={importMode === "merge"}
                    onChange={() => {
                      setImportMode("merge");
                      setArmed(false);
                    }}
                    data-import-mode-merge
                  />
                  <span className="text-text">合并</span>
                  <span className="text-muted">（只加新的；同号用文件里那份，本机独有的一条不动）</span>
                </label>
              </div>
            </fieldset>

            {/*
              逐条对比必须跟着模式说：替换才有「会没掉」，合并一条都不会掉。
              之前两种模式共用同一段「原来那 N 条会没掉」，选了合并还在吓人 —— 那是假的。
            */}
            {importMode === "replace" && importDiff && (
              <p data-import-diff={importDiff.existingOnly} className="mt-2 text-[12px] leading-relaxed text-muted">
                逐条比过：现在有 {importDiff.existingTotal} 条、文件里有 {importDiff.incomingTotal} 条；
                {describeStoreDiff(importDiff)}。
              </p>
            )}
            {importMode === "replace" && importLost.length > 0 && (
              <details data-import-lost className="mt-1 text-[12px] leading-relaxed text-muted">
                <summary className="cursor-pointer text-accent">看会没掉的那几条</summary>
                <ul className="mt-1 space-y-0.5 pl-4">
                  {importLost.map((label) => (
                    <li key={label} className="list-disc">
                      {label}
                    </li>
                  ))}
                  {(importDiff?.existingOnly ?? 0) > importLost.length && (
                    <li className="list-none text-muted">…只列前 {importLost.length} 条</li>
                  )}
                </ul>
              </details>
            )}
            {importMode === "merge" && importDiff && (
              <p data-import-diff-merge className="mt-2 text-[12px] leading-relaxed text-muted">
                逐条比过：文件里 {importDiff.incomingTotal} 条，其中 {importDiff.incomingOnly} 条是新的（加进来）、
                {importDiff.repeated} 条同号（换成文件里那份）；本机独有的 {importDiff.existingTotal - importDiff.repeated}{" "}
                条一条不动。
              </p>
            )}

            {importMode === "replace" ? (
              <p className="mt-3 border-l-2 border-accent/50 pl-3 text-[12px] leading-relaxed text-muted">
                <strong className="text-text">导入会替换这台浏览器里现在的全部日志</strong>
                （训练 / 饮食 / 体重 / 计划），不是合并。想保留现在的数据，先导出一份。
              </p>
            ) : (
              <p
                data-import-merge-note
                className="mt-3 border-l-2 border-accent/50 pl-3 text-[12px] leading-relaxed text-muted"
              >
                合并<strong className="text-text">不会删掉</strong>这台浏览器里的任何记录：
                文件里多出来的加进来，编号相同的用文件里那份。
                注意它也不认「删除」这件事——你删过的记录如果还在文件里，会被加回来。
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void doImport()}
                disabled={busy !== null}
                className={`border px-3 py-1.5 text-[12px] font-bold transition-colors disabled:opacity-60 ${
                  armed
                    ? "border-[rgb(var(--danger))] bg-[rgb(var(--danger))]/15 text-[rgb(var(--danger))]"
                    : "border-accent bg-accent text-[rgb(var(--accent-ink))]"
                }`}
              >
                {busy === "import"
                  ? importMode === "merge"
                    ? "合并中…"
                    : "导入中…"
                  : armed
                    ? "确认替换（这一步真的会覆盖）"
                    : importMode === "merge"
                      ? "合并这份备份"
                      : "导入这份备份"}
              </button>
              <button
                type="button"
                data-import-export-first
                onClick={() => void runExport("json")}
                disabled={busy !== null}
                className="text-[12px] text-muted transition-colors hover:text-accent disabled:opacity-60"
              >
                先导出这台的一份 →
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setPendingText(null);
                  setArmed(false);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className="text-[12px] text-muted transition-colors hover:text-accent"
              >
                换个文件
              </button>
            </div>
          </div>
        )}

        {backup?.exists && (
          <p className="mt-4 text-[12px] leading-relaxed text-muted">
            旧格式（v1）备份还在浏览器里{backup.at ? `（写于 ${formatDate(backup.at.slice(0, 10))}` : ""}
            {backup.expiresAt ? `，${formatDate(backup.expiresAt.slice(0, 10))} 自动删除）` : "）"}。
            它只是迁移前的原文，不会被再次读取。
          </p>
        )}
      </div>

      <div className="mt-6 border border-line p-5">
        <SectionTitle
          index="03"
          label="删除我的记录"
          en="Delete"
          aside={mode === "remote" ? "云端与本机一起删" : "只删这台浏览器"}
        />
        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          {mode === "remote"
            ? "已登录云端模式：这一步会把云端的 7 张表里属于你的行真的删掉，同时清空这台浏览器里的副本。删完两边都空，没有回收站。"
            : "本机模式：删掉这台浏览器里的日志。知识库（肌肉 / 器械 / 动作 / 食物）是随代码发布的，不受影响。"}
        </p>
        <button
          type="button"
          data-delete-all
          onClick={() => void doClear()}
          disabled={busy !== null}
          className={`mt-3 border px-3 py-1.5 text-[12px] transition-colors disabled:opacity-60 ${
            clearArmed
              ? "border-[rgb(var(--danger))] bg-[rgb(var(--danger))]/15 text-[rgb(var(--danger))]"
              : "border-line text-muted hover:border-[rgb(var(--danger))]/60 hover:text-[rgb(var(--danger))]"
          }`}
        >
          {busy === "clear" ? "删除中…" : clearArmed ? "确认全部删除（不可撤销）" : "删除我的全部记录"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 border-l-2 border-[rgb(var(--danger))] bg-[rgb(var(--danger))]/10 px-3 py-2 text-[12px] leading-relaxed text-[rgb(var(--danger))]">
          {error}
        </p>
      )}
      {note && (
        <p role="status" className="mt-4 border-l-2 border-accent/60 px-3 py-2 text-[12px] leading-relaxed text-muted">
          {note}
        </p>
      )}
    </div>
  );
}
