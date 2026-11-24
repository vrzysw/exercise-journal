import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface PageHeaderProps {
  index?: string;
  kicker?: string;
  title: string;
  titleEn?: string;
  description?: string;
  className?: string;
  children?: ReactNode;
}

/** 页面统一页头：序号 + 标题 + 英文副标 + 一句话说明 */
export function PageHeader({
  index,
  kicker,
  title,
  titleEn,
  description,
  className,
  children,
}: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-5 border-b border-line pb-7", className)}>
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0">
          {kicker && (
            <p className="mb-3 font-mono text-label uppercase text-accent">{kicker}</p>
          )}
          <div className="flex items-baseline gap-4">
            {index && (
              <span className="font-mono text-[13px] text-muted/60">{index}</span>
            )}
            <h1 className="text-h1 font-black">{title}</h1>
          </div>
          {titleEn && (
            <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.18em] text-muted">
              {titleEn}
            </p>
          )}
        </div>
        {children}
      </div>
      {description && (
        <p className="max-w-2xl text-[14px] leading-relaxed text-muted">{description}</p>
      )}
    </header>
  );
}
