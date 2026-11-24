import { cn } from "@/lib/cn";

interface ChipRowProps {
  label: string;
  items: string[];
  /** 高亮第一项，用来示意当前默认分类轴 */
  highlightFirst?: boolean;
  className?: string;
}

/** 一行分类轴：label + 若干 chip。步骤 1 只用来说明 IA，不带交互。 */
export function ChipRow({ label, items, highlightFirst, className }: ChipRowProps) {
  return (
    <div className={cn("flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-5", className)}>
      <span className="shrink-0 pt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
        {label}
      </span>
      <ul className="flex flex-wrap gap-2">
        {items.map((item, i) => (
          <li
            key={item}
            className={cn(
              "border px-2.5 py-1 text-[12px]",
              highlightFirst && i === 0
                ? "border-accent/60 text-ink"
                : "border-line text-muted",
            )}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
