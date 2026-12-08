/**
 * 日志模块共用的小组件与格式化函数。
 * 单独放一处的原因：训练/饮食/指标三条线要长得像同一套东西，
 * 各自复制一遍样式必然漂移。
 */

import Link from "next/link";

/** ISO 日期（2026-11-21）→ 「11月21日 周六」 */
export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${d.getMonth() + 1}月${d.getDate()}日 ${weekdays[d.getDay()]}`;
}

/** 2026-11-21 → 2026.11.21（表格里更省宽度） */
export function formatDateShort(iso: string): string {
  return iso.replaceAll("-", ".");
}

/** 本地今天，YYYY-MM-DD。不用 toISOString：那是 UTC，晚上八点后会差一天 */
export function todayIso(): string {
  return new Date().toLocaleDateString("sv-SE");
}

/** 1000 kg 以上折成吨，数字短一点也更好读 */
export function formatVolume(kg: number): string {
  if (kg >= 1000) return `${(kg / 1000).toFixed(1)} 吨`;
  return `${kg} kg`;
}

export function formatWeight(kg: number | null): string {
  return kg == null ? "—" : `${kg} kg`;
}

export function formatNumber(n: number | null | undefined, digits = 1): string {
  return n == null ? "—" : n.toFixed(digits).replace(/\.0$/, "");
}

/* ------------------------------------------------------------------ *
 * 视觉零件
 * ------------------------------------------------------------------ */

export function SectionTitle({
  index,
  label,
  en,
  aside,
}: {
  index: string;
  label: string;
  en?: string;
  aside?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
      <h2 className="flex items-baseline gap-2.5">
        <span className="font-mono text-[11px] text-muted">{index}</span>
        <span className="text-[13px] font-bold tracking-wide text-ink">{label}</span>
        {en && <span className="text-[10px] tracking-[0.22em] text-muted">{en}</span>}
      </h2>
      {aside && <span className="shrink-0 font-mono text-[11px] text-muted">{aside}</span>}
    </div>
  );
}

/** 表单字段壳：统一 label / 输入框 / 提示文字的位置 */
export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <span className="text-[11px] tracking-wide text-muted">{label}</span>
      {children}
      {hint && <span className="text-[10px] leading-relaxed text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full border border-line bg-surface px-3 py-2 font-mono text-[13px] text-ink outline-none transition-colors placeholder:text-muted focus:border-accent/70";

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  /** 下一步该做什么——空态只说「还没有」等于把人晾在原地 */
  action?: { href: string; label: string };
}) {
  return (
    <div className="border border-dashed border-line px-4 py-8 text-center">
      <p className="text-[13px] font-bold text-ink">{title}</p>
      {hint && <p className="mx-auto mt-2 max-w-md text-[11px] leading-relaxed text-muted">{hint}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-4 inline-block border border-accent px-4 py-2 text-[12px] text-accent transition-colors hover:bg-accent hover:text-bg"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

/**
 * 「示例数据」提示条。
 * 存在理由：这一版一进来就有 3 条训练是它替你记的——
 * 不说清楚，用户会以为是自己以前记的。清空按钮就在旁边。
 */
export function DemoBanner({ onClear, busy }: { onClear: () => void; busy?: boolean }) {
  return (
    <div className="flex flex-col gap-2 border border-accent/30 border-l-2 bg-accent/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[11px] leading-relaxed text-ink">
        含<b className="text-accent">示例数据</b>（demo- 开头），不是你的记录。
        <span className="text-muted">记下第一条真实训练后可一键清空。</span>
      </p>
      <button
        type="button"
        onClick={onClear}
        disabled={busy}
        className="shrink-0 self-start whitespace-nowrap border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50 sm:self-auto"
      >
        {busy ? "清理中…" : "清空全部日志"}
      </button>
    </div>
  );
}

export function StatStrip({ items }: { items: readonly { label: string; value: string | number }[] }) {
  return (
    <section
      aria-label="日志概况"
      className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border border-line bg-surface/40 px-4 py-3.5"
    >
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline gap-2">
          <span className="font-mono text-[15px] font-bold text-accent">{item.value}</span>
          <span className="text-[11px] text-muted">{item.label}</span>
        </div>
      ))}
    </section>
  );
}
