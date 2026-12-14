"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

export interface FlowTab {
  id: string;
  /** 标签上的中文名：查肌肉 / 查器械 / 查动作 */
  label: string;
  en: string;
  /** 面板里的一句导语 */
  heading: string;
  desc: string;
  /** 一条真实的站内条目（名字、英文名来自仓储，不是编的） */
  exampleName: string;
  exampleEn: string;
  meta: readonly { label: string; value: string }[];
  points: readonly string[];
  href: string;
  cta: string;
}

/**
 * 「先查后练」三标签切换（M12-8 试验 ②：flowTabs）。
 *
 * 交互本身是 WAI-ARIA tabs：按钮带 role=tab + aria-selected + aria-controls，
 * 方向键 / Home / End 切换并把焦点带到新标签上；面板带 role=tabpanel。
 * 内容由服务端传入真实条目，客户端只负责切显示哪一块，不额外取数。
 */
export function FlowTabs({ tabs }: { tabs: readonly FlowTab[] }) {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (tabs.length === 0) return null;

  const focusTab = (index: number) => {
    const next = (index + tabs.length) % tabs.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusTab(index + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusTab(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusTab(tabs.length - 1);
    }
  };

  return (
    <div className="promo-flow">
      <div
        role="tablist"
        aria-label="先查后练演示"
        className="flex flex-wrap gap-2"
        data-promo-tabs
      >
        {tabs.map((tab, index) => {
          const selected = index === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`promo-flow-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`promo-flow-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(index)}
              onKeyDown={(event) => onKeyDown(event, index)}
              data-promo-tab={tab.id}
              className={cn(
                "tap flex items-baseline gap-2 border px-4 py-2.5 text-[13px] font-bold transition-all duration-200",
                selected
                  ? "border-accent bg-accent text-[rgb(var(--accent-ink))]"
                  : "border-line bg-surface/50 text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <span className="font-mono text-[10px] font-bold tracking-[0.14em]">
                0{index + 1}
              </span>
              {tab.label}
              <span className="font-mono text-[9px] uppercase tracking-[0.14em]">
                {tab.en}
              </span>
            </button>
          );
        })}
      </div>

      {tabs.map((tab, index) => {
        const selected = index === active;
        return (
          <div
            key={tab.id}
            role="tabpanel"
            id={`promo-flow-panel-${tab.id}`}
            aria-labelledby={`promo-flow-tab-${tab.id}`}
            hidden={!selected}
            tabIndex={0}
            data-promo-panel={tab.id}
            className="mt-4 border border-line bg-surface/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <div className="grid gap-0 md:grid-cols-[1.05fr_1fr]">
              <div className="p-5 md:p-7">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
                  {tab.label} · 真实条目示例
                </p>
                <h3 className="mt-3 text-h2 font-black">
                  {tab.exampleName}
                  <span className="ml-2 align-baseline font-mono text-[11px] font-normal uppercase tracking-[0.12em] text-muted">
                    {tab.exampleEn}
                  </span>
                </h3>
                <p className="mt-3 max-w-md text-[13px] leading-relaxed text-muted">{tab.desc}</p>

                <ul className="mt-5 flex flex-col gap-2">
                  {tab.points.map((point) => (
                    <li key={point} className="flex gap-2.5 text-[13px] leading-relaxed text-ink">
                      <span aria-hidden className="mt-[7px] block h-1.5 w-1.5 shrink-0 bg-accent" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={tab.href}
                  className="tap mt-6 inline-flex items-center gap-2 border border-accent px-4 py-2.5 text-[12px] font-bold text-accent transition-colors hover:bg-accent hover:text-[rgb(var(--accent-ink))]"
                >
                  {tab.cta}
                  <span aria-hidden>→</span>
                </Link>
              </div>

              <div className="border-t border-line p-5 md:border-l md:border-t-0 md:p-7">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                  {tab.heading}
                </p>
                <dl className="mt-4 flex flex-col">
                  {tab.meta.map((row, i) => (
                    <div
                      key={row.label}
                      className={cn(
                        "flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3",
                        i > 0 && "border-t border-line",
                      )}
                    >
                      <dt className="w-20 shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                        {row.label}
                      </dt>
                      <dd className="text-[13px] leading-relaxed text-ink">{row.value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 border-l-2 border-accent pl-3 text-[11px] leading-relaxed text-muted">
                  以上字段都来自站内数据文件；点进去能看到同一条目的完整页面。
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
