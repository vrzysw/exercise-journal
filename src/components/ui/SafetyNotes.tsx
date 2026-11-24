import { cn } from "@/lib/cn";

interface SafetyNotesProps {
  notes: readonly string[];
  className?: string;
  /** 标题文案：器械用「安全注意」，动作也用同一句，但允许覆盖 */
  title?: string;
  emptyText?: string;
}

/**
 * 安全提示块——器械与动作共用。
 *
 * 为什么单独成块、不与"步骤"混排：塞进有序列表会被用户当成又一次"调节/下一步"，
 * 而不是"停下来别做"。呈现位置本身就是信息的一部分。
 */
export function SafetyNotes({
  notes,
  className,
  title = "Safety · 安全注意",
  emptyText = "暂无安全条目——不是\"没有风险\"，是还没写。",
}: SafetyNotesProps) {
  if (notes.length === 0) {
    return (
      <div className={cn("border-l-2 border-line px-4 py-3", className)}>
        <p className="text-[13px] leading-relaxed text-muted">{emptyText}</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "border border-accent/40 border-l-2 border-l-accent bg-accent/[0.05] px-4 py-3",
        className,
      )}
    >
      <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
        {title}
      </p>
      <ul className="flex flex-col gap-1.5">
        {notes.map((n) => (
          <li key={n} className="flex gap-2 text-[13px] leading-relaxed text-ink/90">
            <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 bg-accent" />
            <span>{n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
