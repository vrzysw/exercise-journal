"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ROUTES } from "@/lib/routes";
import {
  calcVolume,
  VOLUME_LIMITS,
  VOLUME_VISUAL_MAX,
} from "@/lib/promo";

const fmt = (n: number) => n.toLocaleString("zh-CN");

/**
 * 「算算今天练了多少」容量滑杆（M12-8 试验 ③：volumeDemo）。
 *
 * 演示的是日志页真实的算法：训练容量 = 重量 × 次数 × 组数。
 * 三个原生 range 输入，键盘可调、带 aria-valuetext；数值实时写入
 * 一个 aria-live 的输出区，读屏用户也能听到变化。
 * 「就用这个方案去记一笔」跳到真实的录入页（不预填，避免跨页状态契约）。
 */
export function VolumeDemo() {
  const uid = useId();
  const [weight, setWeight] = useState<number>(VOLUME_LIMITS.weight.default);
  const [reps, setReps] = useState<number>(VOLUME_LIMITS.reps.default);
  const [sets, setSets] = useState<number>(VOLUME_LIMITS.sets.default);

  const volume = calcVolume(weight, reps, sets);
  const barPct = Math.max(4, Math.min(100, Math.round((volume / VOLUME_VISUAL_MAX) * 100)));

  const fields = [
    {
      key: "weight" as const,
      label: "重量",
      value: weight,
      display: `${weight} kg`,
      limits: VOLUME_LIMITS.weight,
      set: setWeight,
    },
    {
      key: "reps" as const,
      label: "每组次数",
      value: reps,
      display: `${reps} 次`,
      limits: VOLUME_LIMITS.reps,
      set: setReps,
    },
    {
      key: "sets" as const,
      label: "组数",
      value: sets,
      display: `${sets} 组`,
      limits: VOLUME_LIMITS.sets,
      set: setSets,
    },
  ];

  return (
    <div
      className="border border-line bg-surface/50"
      data-promo-volume-demo
      aria-label="训练容量演示"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-5 py-4 md:px-7">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            Training volume · 实时算
          </p>
          <p className="mt-1 text-[12px] text-muted">拖动滑杆，看今天这次训练的总容量：</p>
        </div>
        <div className="text-right">
          <output
            htmlFor={`${uid}-weight ${uid}-reps ${uid}-sets`}
            data-promo-volume
            aria-live="polite"
            className="font-mono text-[clamp(30px,5vw,44px)] font-black leading-none text-accent"
          >
            {fmt(volume)}
            <span className="ml-1.5 text-[13px] font-bold text-muted">kg</span>
          </output>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            {weight} kg × {reps} 次 × {sets} 组
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-1 px-5 py-4 md:px-7">
        {fields.map((f) => (
          <div key={f.key} className="grid gap-x-4 gap-y-1 sm:grid-cols-[7rem_1fr_5.5rem] sm:items-center">
            <label
              htmlFor={`${uid}-${f.key}`}
              className="text-[12px] font-bold text-ink"
            >
              {f.label}
            </label>
            <input
              id={`${uid}-${f.key}`}
              type="range"
              min={f.limits.min}
              max={f.limits.max}
              step={f.limits.step}
              value={f.value}
              onChange={(event) => f.set(Number(event.target.value))}
              aria-valuetext={f.display}
              data-promo-range={f.key}
              className="promo-range w-full"
            />
            <span
              className="font-mono text-[12px] font-bold text-ink sm:text-right"
              data-promo-range-value={f.key}
            >
              {f.display}
            </span>
          </div>
        ))}

        {/* 纯装饰的容量条：刻度上限 = 最大滑杆组合，不代表建议量 */}
        <div className="mt-2 h-1.5 w-full bg-line" aria-hidden="true">
          <div
            className="h-full bg-accent transition-[width] duration-300 ease-out"
            style={{ width: `${barPct}%` }}
          />
        </div>
        <p className="mt-1 font-mono text-[10px] text-muted">
          容量 = 重量 × 次数 × 组数，与日志页「总容量」同一算法。
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link
            href={ROUTES.journalNew}
            className="tap promo-cta-glow inline-flex items-center gap-2 border border-accent bg-accent px-5 py-3 text-[13px] font-bold text-[rgb(var(--accent-ink))] transition-[filter] hover:brightness-110"
          >
            就用这个方案去记一笔
            <span aria-hidden>→</span>
          </Link>
          <span className="text-[11px] leading-relaxed text-muted">
            不用登录，数据先存在这台设备；到录入页还能改动作、日期和组次。
          </span>
        </div>
      </div>
    </div>
  );
}
