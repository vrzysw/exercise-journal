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

/** 页面统一页头：标题 + 一句话说明（2026-12-10 起不再渲染序号与英文副标） */
export function PageHeader({
  kicker,
  title,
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
          <h1 className="text-h1 font-black">{title}</h1>
        </div>
        {children}
      </div>
      {description && (
        <p className="max-w-2xl text-[14px] leading-relaxed text-muted">{description}</p>
      )}
    </header>
  );
}
