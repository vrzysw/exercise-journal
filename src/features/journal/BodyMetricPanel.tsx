"use client";

import { useState } from "react";
import { createBodyMetric, deleteBodyMetric } from "@/data/repositories";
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
import { useBodyMetrics } from "./useJournal";

/**
 * 身体指标：一个表单 + 一张表。
 *
 * 只强制两个字段（日期、体重），其余可选：
 *   体脂率在没有专业设备时基本都是错的，腰围才是普通人能量准的第二个指标。
 *   所以体脂空着比瞎填好——页面显示「—」而不是 0。
 */
export function BodyMetricPanel() {
  const { items, loading, reload } = useBodyMetrics();
  const [date, setDate] = useState(todayIso());
  const [weightKg, setWeightKg] = useState("");
  const [waistCm, setWaistCm] = useState("");
  const [bodyFatPct, setBodyFatPct] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const latest = items[0] ?? null;
  const first = items[items.length - 1] ?? null;
  const latestWeight = latest?.weightKg ?? null;
  const firstWeight = first?.weightKg ?? null;
  const span = latestWeight != null && firstWeight != null && items.length > 1 ? latestWeight - firstWeight : null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const weight = Number(weightKg);
    if (!weightKg.trim() || !Number.isFinite(weight) || weight <= 0) {
      setError("体重必须是正数（kg）。");
      return;
    }

    setBusy(true);
    try {
      await createBodyMetric({
        date,
        weightKg: weight,
        waistCm: waistCm.trim() ? Number(waistCm) : null,
        bodyFatPct: bodyFatPct.trim() ? Number(bodyFatPct) : null,
        note: note.trim() || null,
      });
      setWeightKg("");
      setWaistCm("");
      setBodyFatPct("");
      setNote("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setBusy(true);
    await deleteBodyMetric(id);
    await reload();
    setPendingDelete(null);
    setBusy(false);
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

      <section className="flex flex-col gap-3">
        <SectionTitle index="01" label="记一次" en="New entry" />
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

          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full border border-accent bg-accent px-4 py-2 text-[12px] font-bold text-[rgb(var(--accent-ink))] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "保存中…" : "记下来"}
            </button>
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
          <p className="py-8 text-center text-[12px] text-muted/60">读取本地日志…</p>
        ) : items.length === 0 ? (
          <EmptyState title="还没有记录" hint="体重变化是慢变量：一天看不出来，三周能看出来。" />
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line">
                {["日期", "体重", "腰围", "体脂", "备注", ""].map((h, i) => (
                  <th
                    key={i}
                    scope="col"
                    className="py-2 pr-3 text-[10px] font-normal tracking-[0.18em] text-muted/60"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <tr key={m.id} className="border-b border-line/50 align-baseline">
                  <td className="py-2 pr-3 font-mono text-[12px] text-muted/70">{formatDate(m.date)}</td>
                  <td className="py-2 pr-3 font-mono text-[12px] font-bold text-ink">
                    {formatWeight(m.weightKg)}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[12px] text-muted/70">
                    {m.waistCm == null ? "—" : `${formatNumber(m.waistCm)} cm`}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[12px] text-muted/70">
                    {m.bodyFatPct == null ? "—" : `${formatNumber(m.bodyFatPct)} %`}
                  </td>
                  <td className="py-2 pr-3 text-[11px] text-muted/70">
                    {m.note ?? "—"}
                    {isDemoId(m.id) && (
                      <span className="ml-2 border border-line px-1.5 py-0.5 text-[9px] text-muted/60">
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
                          onClick={() => void handleDelete(m.id)}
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
                      <button
                        type="button"
                        onClick={() => setPendingDelete(m.id)}
                        className="text-[11px] text-muted/40 hover:text-accent"
                      >
                        删
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="text-[11px] leading-relaxed text-muted/60">
        以上指标仅作自我记录，不构成医疗建议。体重异常波动、持续下降或伴随其他症状时请就医。
      </p>
    </div>
  );
}
