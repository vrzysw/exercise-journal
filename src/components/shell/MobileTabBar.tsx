"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULES } from "@/lib/routes";
import { cn } from "@/lib/cn";

/** 移动端底部四宫格：四入口常驻，桌面端隐藏 */
export function MobileTabBar() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur md:hidden"
      style={{ height: "var(--tab-h)" }}
      aria-label="主导航"
    >
      <div className="grid h-full grid-cols-4">
        {MODULES.map((m) => {
          const active = isActive(m.href);
          return (
            <Link
              key={m.id}
              href={m.href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 transition-colors duration-150",
                active ? "text-ink" : "text-muted",
              )}
            >
              <span
                className={cn(
                  "absolute inset-x-0 top-0 h-0.5 bg-accent transition-opacity duration-150",
                  active ? "opacity-100" : "opacity-0",
                )}
              />
              <span className={cn("font-mono text-[10px]", active ? "text-accent" : "text-muted/70")}>
                {m.index}
              </span>
              <span className="text-[12px] font-medium">{m.title}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
