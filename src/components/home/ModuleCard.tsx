import Link from "next/link";
import type { ReactNode } from "react";
import type { ModuleMeta } from "@/lib/routes";

interface ModuleCardProps {
  module: ModuleMeta;
  /** 每日高频入口：跨整行、加橙边、加"每日"标 */
  featured?: boolean;
  /** 卡片里的补充信息（首页日志卡用它挂"上次训练 X 天前"这类实时状态） */
  footnote?: ReactNode;
}

/**
 * 卡片右下角的状态标。
 * 内容已落地的模块显示"内容已就绪"，占位模块显示"步骤 N 填充"——
 * 首页是用户判断"这东西做到哪了"的唯一入口，这里写错等于骗人。
 *
 * 2026-11-25 从「已填充 · Live」改成现在的说法：Live 会让人以为
 * 已经上线、可以登录同步，而实际上数据只在本机。
 */
function StatusTag({ module }: { module: ModuleMeta }) {
  if (module.filled) {
    return (
      <span className="border border-accent/40 px-1.5 py-[3px] font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
        {module.daily ? "可记录 · 可同步" : "参考资料"}
      </span>
    );
  }
  return (
    <span className="font-mono text-[11px] text-muted">{module.plannedIn} 填充</span>
  );
}

export function ModuleCard({ module, featured = false, footnote }: ModuleCardProps) {
  if (featured) {
    return (
      <Link
        href={module.href}
        className="group relative flex flex-col justify-between gap-6 border border-accent/50 border-l-2 border-l-accent bg-accent/[0.06] p-6 transition-colors duration-150 hover:border-accent hover:bg-accent/[0.1] md:flex-row md:items-center md:gap-10 md:p-7"
      >
        <div className="flex items-start gap-5">
          <span className="mt-1 font-mono text-[11px] text-accent">{module.index}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-h2 font-black">{module.title}</h2>
              <span className="border border-accent/60 px-2 py-[3px] font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                每日入口 · Daily
              </span>
            </div>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
              {module.titleEn}
            </p>
            <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-muted">
              {module.blurb}
            </p>
            {footnote}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-5 border-t border-accent/20 pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <StatusTag module={module} />
          <span className="text-[15px] text-accent transition-transform duration-150 group-hover:translate-x-1">
            →
          </span>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={module.href}
      className="group relative flex min-h-[176px] flex-col justify-between border border-line bg-surface/30 p-5 transition-colors duration-150 hover:border-accent/70 hover:bg-surface sm:p-6 md:min-h-[228px]"
    >
      <span className="absolute right-5 top-5 font-mono text-[11px] text-muted">
        {module.index}
      </span>

      <div>
        <h2 className="text-h2 font-black">{module.title}</h2>
        <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          {module.titleEn}
        </p>
        <p className="mt-4 max-w-md text-[13px] leading-relaxed text-muted">
          {module.blurb}
        </p>
      </div>

      <div className="mt-7 flex items-center justify-between border-t border-line pt-4">
        <StatusTag module={module} />
        <span className="text-[15px] text-accent transition-transform duration-150 group-hover:translate-x-1">
          →
        </span>
      </div>
    </Link>
  );
}
