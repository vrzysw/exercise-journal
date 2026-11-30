"use client";

import { useState } from "react";
import {
  createBodyMetric,
  deleteBodyMetric,
  restoreBodyMetric,
  updateBodyMetric,
} from "@/data/repositories";
import type { BodyMetric } from "@/domain";
import { isDemoId } from "@/domain";
import {
  EmptyState,
  Field,
  SectionTitle,
  StatStrip,
  formatDate,
  formatNumber,
  formatWeight,
  inputClass,
  todayIso,
} from "./Parts";
import { UndoBanner } from "./UndoBanner";
import { QueuedChip, useQueuedMap } from "./QueuedNotice";
import { useUndoWindow } from "./use-undo";
import { useBodyMetrics } from "./useJournal";
import { WeightTrend } from "./WeightTrend";
import { BodyFatTrend } from "./BodyFatTrend";

/**
 * 身体指标：一张趋势图、一个表单、一张表。
 *
 * 只强制两个字段（日期、体重），其余可选：
 *   体脂率在没有专业设备时基本都是错的，腰围才是普通人能量准的第二个指标。
 *   所以体脂空着比瞎填好——页面显示「—」而不是 0。
 *
 * M2-3 起可编辑（整条覆盖，不做字段级 diff）与可撤销（删除后 10 秒内存窗口）。
 */
export function BodyMetricPanel() {
  const { items, loading, reload } = useBodyMetrics();
  const [date, setDate] = useState(todayIso());
  const [weightKg, setWeightKg] = useState("");
  const [waistCm, setWaistCm] = useState("");
  const [bodyFatPct, setBodyFatPct] = useState("");
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<BodyMetric | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const undo = useUndoWindow();
  // 断网时新建的体重记录只在本机——行里给个「待上传」，别让人以为云端已经有了
  const queued = useQueuedMap();

  const latest = items[0] ?? null;
  const first = items[items.length - 1] ?? null;
  const latestWeight = latest?.weightKg ?? null;
  const firstWeight = first?.weightKg ?? null;
  const span = latestWeight != null && firstWeight != null && items.length > 1 ? latestWeight - firstWeight : null;

  function resetForm() {
    setWeightKg("");
    setWaistCm("");
    setBodyFatPct("");
    setNote("");
    setEditingId(null);
  }

  function startEdit(metric: BodyMetric) {
    setEditingId(metric.id);
    setDate(metric.date);
    setWeightKg(String(metric.weightKg));
    setWaistCm(metric.waistCm == null ? "" : String(metric.waistCm));
    setBodyFatPct(metric.bodyFatPct == null ? "" : String(metric.bodyFatPct));
    setNote(metric.note ?? "");
    setError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const weight = Number(weightKg);
    if (!weightKg.trim() || !Number.isFinite(weight) || weight <= 0) {
      setError("体重必须是正数（kg）。");
      return;
    }

    const input = {
      date,
      weightKg: weight,
      waistCm: waistCm.trim() ? Number(waistCm) : null,
      bodyFatPct: bodyFatPct.trim() ? Number(bodyFatPct) : null,
      note: note.trim() || null,
    };

    setBusy(true);
    try {
      if (editingId) {
        const next = await updateBodyMetric(editingId, input);
        if (!next) {
          setError("这条记录已经不在了（可能在别的标签页被删掉）。");
          setBusy(false);
          return;
        }
      } else {
        await createBodyMetric(input);
        // 新建才清空表单：编辑时清空会让"改完想再调一点"变成重新填
        resetForm();
      }
      await reload();
      if (editingId) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(metric: BodyMetric) {
    setBusy(true);
    setUndoError(null);
    const ok = await deleteBodyMetric(metric.id);
    setBusy(false);
    setPendingDelete(null);

    if (!ok) {
      setUndoError("没删掉：浏览器没让写本地存储（无痕模式、或站点数据被禁用）。");
      return;
    }

    setSnapshot(metric);
    undo.start(`${formatDate(metric.date)} · ${formatWeight(metric.weightKg)}`);
    if (editingId === metric.id) resetForm();
    await reload();
  }

  async function handleUndo() {
    if (!snapshot) return;
    const result = await restoreBodyMetric(snapshot);
    if (result === "restored") {
      setSnapshot(null);
      undo.clear();
      setUndoError(null);
      await reload();
      return;
    }
    setUndoError(
      result === "conflict"
        ? "恢复失败：同一天已经有另一条记录占了这个位置。"
        : "恢复失败：浏览器没让写本地存储。",
    );
    setSnapshot(null);
    undo.clear();
  }

  return (
    <div className="flex flex-col gap-6">
      <StatStrip
        items={[
          { label: "条记录", value: items.length },
          { label: "最新体重", value: formatWeight(latestWeight) },
          {
            label: "首尾变化",
            value: span == null ? "—" : `${span > 0 ? "+" : ""}${span.toFixed(1)} kg`,
          },
        ]}
      />

      {snapshot && undo.pending && (
        <UndoBanner
          label={`${formatDate(snapshot.date)} · ${formatWeight(snapshot.weightKg)}`}
          secondsLeft={undo.secondsLeft}
          onUndo={() => void handleUndo()}
          onDismiss={() => {
            setSnapshot(null);
            undo.clear();
          }}
        />
      )}
      {undoError && (
        <p role="alert" className="text-[11px] text-accent">
          {undoError}
        </p>
      )}

      <WeightTrend metrics={items} />
      {/* 体脂单独一张图、单独一根轴（docs/17 #19）：和体重叠在一根轴上，80 kg 会把 20% 压成直线 */}
      <BodyFatTrend metrics={items} />

      <section className="flex flex-col gap-3">
        <SectionTitle
          index="01"
          label={editingId ? "改这一次" : "记一次"}
          en={editingId ? "Edit entry" : "New entry"}
          aside={editingId ? "保存就是覆盖，没有版本历史" : undefined}
        />
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="日期 Date">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
              required
            />
          </Field>
          <Field label="体重 kg" hint="晨起空腹、上完厕所后最稳定">
            <input
              type="number"
              step="0.1"
              min={0}
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="77.9"
              className={inputClass}
            />
          </Field>
          <Field label="腰围 cm（可选）">
            <input
              type="number"
              step="0.5"
              min={0}
              value={waistCm}
              onChange={(e) => setWaistCm(e.target.value)}
              placeholder="83"
              className={inputClass}
            />
          </Field>
          <Field label="体脂 %（可选）" hint="没有设备就别填，猜的数字比空着更糟">
            <input
              type="number"
              step="0.1"
              min={0}
              max={70}
              value={bodyFatPct}
              onChange={(e) => setBodyFatPct(e.target.value)}
              placeholder="—"
              className={inputClass}
            />
          </Field>

          <Field label="备注（可选）" className="sm:col-span-2 lg:col-span-3">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="同一位置、呼气末测量"
              className={inputClass}
            />
          </Field>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 border border-accent bg-accent px-4 py-2 text-[12px] font-bold text-[rgb(var(--accent-ink))] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "保存中…" : editingId ? "保存修改" : "记下来"}
            </button>
            {editingId && (
              <button
                type="button"
                disabled={busy}
                onClick={resetForm}
                className="border border-line px-3 py-2 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50"
              >
                取消
              </button>
            )}
          </div>
        </form>
        {error && (
          <p role="alert" className="text-[11px] text-accent">
            {error}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle index="02" label="历史" en="History" aside={`${items.length} 条`} />
        {loading ? (
          <p className="py-8 text-center text-[12px] text-muted">读取本地日志…</p>
        ) : items.length === 0 ? (
          <EmptyState title="还没有记录" hint="体重变化是慢变量：一天看不出来，三周能看出来。" />
        ) : (
          <div className="flex flex-col gap-2">
            {/* 与训练列表同一处理：列放不下就说清楚能滑（只加 min-w 会让人以为「就这几列」） */}
            <p className="text-[10px] text-muted sm:hidden" data-table-hint>
              这张表有 6 列，左右滑动看全。
            </p>
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="group"
              aria-label="体重历史表，内容较宽时可横向滚动"
            >
              <table
                className="w-full min-w-[520px] border-collapse text-left"
                data-metric-table
              >
                <caption className="sr-only">
                  身体指标历史：日期、体重、腰围、体脂率、备注，以及每行的编辑与删除
                </caption>
                <thead>
                  <tr className="border-b border-line">
                    {["日期", "体重", "腰围", "体脂", "备注", "操作"].map((h) => (
                      <th
                        key={h}
                        scope="col"
                        className="py-2 pr-3 text-[10px] font-normal tracking-[0.18em] text-muted"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((m) => (
                    <tr
                      key={m.id}
                      data-metric-row={m.id}
                      className={
                        editingId === m.id
                          ? "border-b border-line/50 bg-accent/[0.06] align-baseline"
                          : "border-b border-line/50 align-baseline"
                      }
                    >
                      {/* 行首用 th scope="row"：读屏会念「11月26日 周四 体重 77.9 kg」，
                          否则一张六列表只念单元格、不知道该行是哪天 */}
                      <th scope="row" className="py-2 pr-3 text-left font-mono text-[12px] font-normal text-muted">
                        {formatDate(m.date)}
                      </th>
                      <td className="py-2 pr-3 font-mono text-[12px] font-bold text-ink">
                        <span className="flex items-baseline gap-1.5">
                          {formatWeight(m.weightKg)}
                          {queued.get(m.id) && <QueuedChip status={queued.get(m.id)!} />}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono text-[12px] text-muted">
                        {m.waistCm == null ? "—" : `${formatNumber(m.waistCm)} cm`}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[12px] text-muted">
                        {m.bodyFatPct == null ? "—" : `${formatNumber(m.bodyFatPct)} %`}
                      </td>
                      <td className="py-2 pr-3 text-[11px] text-muted">
                        {m.note ?? "—"}
                        {isDemoId(m.id) && (
                          <span className="ml-2 border border-line px-1.5 py-0.5 text-[9px] text-muted">
                            示例
                          </span>
                        )}
                      </td>
                      <td className="py-2 text-right">
                        {pendingDelete === m.id ? (
                          <span className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(m)}
                              className="text-[11px] text-accent hover:underline disabled:opacity-50"
                            >
                              确认删
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(null)}
                              className="text-[11px] text-muted hover:text-ink"
                            >
                              取消
                            </button>
                          </span>
                        ) : (
                          <span className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(m)}
                              className="text-[11px] text-muted hover:text-accent"
                            >
                              改
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(m.id)}
                              className="text-[11px] text-muted hover:text-accent"
                            >
                              删
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <p className="text-[11px] leading-relaxed text-muted">
        以上指标仅作自我记录，不构成医疗建议。体重异常波动、持续下降或伴随其他症状时请就医。
      </p>
    </div>
  );
}
