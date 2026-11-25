"use client";

/**
 * 删除后的撤销条。
 *
 * 文案里带秒数，是因为"10 秒内可撤销"如果只写在按钮旁边，
 * 用户不知道还剩几秒，会以为随时都能撤——时间一过才发现没了。
 */
export function UndoBanner({
  label,
  secondsLeft,
  busy = false,
  onUndo,
  onDismiss,
}: {
  label: string;
  secondsLeft: number;
  busy?: boolean;
  onUndo: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-3 border border-accent/50 border-l-2 bg-accent/[0.08] px-4 py-2.5"
    >
      <p className="text-[12px] text-ink/90">
        已删除「{label}」·{" "}
        <span className="font-mono text-accent">{secondsLeft}</span>{" "}
        秒内可撤销
      </p>
      <span className="flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={onUndo}
          className="border border-accent bg-accent px-3 py-1 text-[11px] font-bold text-[rgb(var(--accent-ink))] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "恢复中…" : "撤销删除"}
        </button>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-[11px] text-muted hover:text-ink"
          >
            不用了
          </button>
        )}
      </span>
    </div>
  );
}
