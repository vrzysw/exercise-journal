"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/cn";

/**
 * 日志模块的二级导航（2026-12-09 从 7 个合并到 5 个）。
 *
 * 为什么要合并：7 个 tab 已经比一级导航还长，而「计划」是训练的模板、
 * 「数据」是低频备份——它们都寄居在更大的入口下，不该各占一个主 tab。
 *
 * 现在的 5 个：概览 / 训练 / 饮食 / 身体 / 进度。
 * - 训练 tab 下面是「训练记录 | 训练计划」小切换（`data-workout-switch`）；
 * - 数据与备份的入口在概览页底部（低频操作不占导航）。
 */
const TABS = [
  { href: ROUTES.journal, label: "概览", en: "Overview" },
  { href: ROUTES.journalWorkout, label: "训练", en: "Workout" },
  { href: ROUTES.journalDiet, label: "饮食", en: "Diet" },
  { href: ROUTES.journalBody, label: "身体", en: "Body" },
  { href: ROUTES.journalProgress, label: "进度", en: "Progress" },
] as const;

export function JournalTabs() {
  const pathname = usePathname();

  const inWorkoutGroup =
    pathname.startsWith(ROUTES.journalWorkout) ||
    pathname.startsWith(ROUTES.journalNew) ||
    pathname.startsWith(ROUTES.journalRoutines) ||
    pathname.startsWith(ROUTES.routineNew);

  const isActive = (href: string) => {
    if (href === ROUTES.journal) return pathname === href;
    if (href === ROUTES.journalWorkout) return inWorkoutGroup;
    return pathname.startsWith(href);
  };

  /**
   * 右上角那个「+ 记一笔」只在「这一页自己没有录入表单」时出现：
   * 饮食页有 FoodPicker、身体页有「记一次」表单、计划页有自己的新建按钮、
   * 新建训练页本身就是表单——再放一个跳转按钮是重复入口。
   */
  const hideCta =
    pathname.startsWith(ROUTES.journalDiet) ||
    pathname.startsWith(ROUTES.journalBody) ||
    pathname.startsWith(ROUTES.journalProgress) ||
    pathname.startsWith(ROUTES.journalRoutines) ||
    pathname.startsWith(ROUTES.routineNew) ||
    pathname === ROUTES.journalNew;

  const cta = hideCta
    ? null
    : {
        href: ROUTES.journalNew,
        label: pathname.startsWith(ROUTES.journalWorkout) ? "记训练" : "记一笔",
      };

  return (
    <nav aria-label="日志分类" className="flex flex-wrap items-center gap-2">
      {TABS.map((tab) => {
        const active = isActive(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            data-journal-tab={tab.en.toLowerCase()}
            aria-current={active ? "page" : undefined}
            className={cn(
              "tap flex items-baseline gap-1.5 border px-3 py-1.5 transition-colors",
              active
                ? "border-accent/60 bg-accent/[0.08] text-accent"
                : "border-line text-muted hover:border-line-strong hover:text-ink",
            )}
          >
            <span className="text-[12px] font-medium">{tab.label}</span>
            <span className="text-[9px] tracking-[0.16em]">{tab.en}</span>
          </Link>
        );
      })}

      {inWorkoutGroup && (
        <div
          className="flex items-center gap-1 border border-line p-1"
          data-workout-switch
          aria-label="训练子分类"
        >
          <SwitchLink
            href={ROUTES.journalWorkout}
            active={pathname.startsWith(ROUTES.journalWorkout) || pathname === ROUTES.journalNew}
          >
            训练记录
          </SwitchLink>
          <SwitchLink
            href={ROUTES.journalRoutines}
            active={pathname.startsWith(ROUTES.journalRoutines) || pathname.startsWith(ROUTES.routineNew)}
          >
            训练计划
          </SwitchLink>
        </div>
      )}

      {cta && (
        <Link
          href={cta.href}
          className={cn(
            "tap ml-auto flex items-center gap-1.5 border px-3 py-1.5 text-[12px] font-bold transition-colors",
            pathname === ROUTES.journalNew
              ? "border-accent bg-accent text-[rgb(var(--accent-ink))]"
              : "border-accent/50 text-accent hover:bg-accent hover:text-[rgb(var(--accent-ink))]",
          )}
        >
          <span aria-hidden>+</span> {cta.label}
        </Link>
      )}
    </nav>
  );
}

function SwitchLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "px-2.5 py-1 text-[11px] transition-colors",
        active ? "bg-accent text-[rgb(var(--accent-ink))]" : "text-muted hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}
