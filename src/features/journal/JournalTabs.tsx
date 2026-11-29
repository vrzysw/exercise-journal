"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/cn";

const TABS = [
  { href: ROUTES.journal, label: "概览", en: "Overview" },
  { href: ROUTES.journalWorkout, label: "训练", en: "Workout" },
  { href: ROUTES.journalDiet, label: "饮食", en: "Diet" },
  { href: ROUTES.journalBody, label: "身体", en: "Body" },
  { href: ROUTES.journalRoutines, label: "计划", en: "Routine" },
  { href: ROUTES.journalProgress, label: "进度", en: "Progress" },
  { href: ROUTES.journalData, label: "数据", en: "Data" },
] as const;

/**
 * 日志模块的二级导航。
 * 四个方向共用一条「每日入口」，但训练/饮食/指标是三种不同的记录行为，
 * 混在一页会变成"什么都放一点"的仪表盘——所以二级页各归各的，
 * 概览只负责"最近发生了什么"。
 */
export function JournalTabs() {
  const pathname = usePathname();

  /**
   * 右上角那个「+ 记一笔」只在"这一页自己没有录入表单"时出现：
   * 饮食页有 FoodPicker、身体页有「记一次」表单，再放一个跳转按钮是重复入口。
   * 训练列表页才是真的缺一个入口，所以到那儿文案也换成「记训练」——点下去到的是训练表单。
   */
  const cta =
    pathname.startsWith(ROUTES.journalDiet) ||
    pathname.startsWith(ROUTES.journalBody) ||
    pathname.startsWith(ROUTES.journalRoutines) ||
    pathname.startsWith(ROUTES.journalProgress) ||
    pathname.startsWith(ROUTES.journalData)
      ? null
      : {
          href: ROUTES.journalNew,
          label: pathname.startsWith(ROUTES.journalWorkout) ? "记训练" : "记一笔",
        };

  return (
    <nav aria-label="日志分类" className="flex flex-wrap items-center gap-2">
      {TABS.map((tab) => {
        const active =
          tab.href === ROUTES.journal ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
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

      {cta && (
        <Link
          href={cta.href}
          className={cn(
            // 注意：这里不能写成「基类 text-accent + 激活时再叠 text-[accent-ink]」——
            // 两个都是同一属性的工具类，谁生效取决于编译后的 CSS 顺序而不是 class 书写顺序，
            // 实测会导致「橙底 + 橙字」四个字彻底看不见（M1-5 截图复核时抓到）。
            // 所以两种状态各自写全，不留任何颜色冲突。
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
