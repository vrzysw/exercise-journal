import { cn } from "@/lib/cn";

interface AnatomyFieldProps {
  /** 字段名（英文，与 domain 字段一致） */
  field: string;
  /** 中文名 */
  label: string;
  value: string | null;
  className?: string;
}

/**
 * 解剖字段的展示单元。
 *
 * 关键行为：value 为 null 时显示「待校对」而不是省略整行。
 * 省略会让用户以为这块肌肉"没有起点"，而真相是"我们还没校对"——
 * 在解剖数据上，这两者的区别足够严重。
 */
export function AnatomyField({ field, label, value, className }: AnatomyFieldProps) {
  const pending = !value;

  return (
    <div className={cn("flex flex-col gap-1.5 border-t border-line/70 py-3", className)}>
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted/70">
          {field}
        </span>
        <span className="text-[12px] text-muted">{label}</span>
      </div>
      <p
        className={cn(
          "text-[14px] leading-relaxed",
          pending ? "text-muted/50 italic" : "text-ink",
        )}
      >
        {value ?? "待校对"}
      </p>
    </div>
  );
}
