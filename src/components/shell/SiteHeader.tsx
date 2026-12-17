"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULES, ROUTES } from "@/lib/routes";
import { cn } from "@/lib/cn";
import { AccountMenu } from "@/features/account/AccountMenu";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-[var(--nav-h)] w-full max-w-page items-center gap-2 px-4 sm:gap-6 sm:px-8 lg:px-10 2xl:px-12">
        <Link href={ROUTES.home} className="tap flex items-baseline gap-2">
          <span className="text-[15px] font-black tracking-[0.16em]">EXERCISE</span>
          <span className="hidden border border-line px-1.5 py-0.5 font-mono text-[10px] tracking-widest text-muted sm:inline">
            v0.2
          </span>
        </Link>

        <nav className="ml-auto hidden items-center gap-1 md:flex">
          {MODULES.map((m) => (
            <Link
              key={m.id}
              href={m.href}
              className={cn(
                "tap group relative flex items-baseline gap-2 px-3 py-2 text-[13px] transition-colors duration-150",
                isActive(m.href) ? "text-ink" : "text-muted hover:text-ink",
              )}
            >
              <span className="font-mono text-[10px] text-accent">{m.index}</span>
              <span className="font-medium">{m.title}</span>
              <span
                className={cn(
                  "absolute inset-x-3 -bottom-px h-0.5 bg-accent transition-opacity duration-150",
                  isActive(m.href) ? "opacity-100" : "opacity-0 group-hover:opacity-40",
                )}
              />
            </Link>
          ))}
          <div className="ml-2 flex items-center gap-2">
            <ThemeToggle />
            <AccountMenu />
            <Link
              href={ROUTES.disclaimer}
              className="tap border border-line px-3 py-2 text-[12px] text-muted transition-colors duration-150 hover:border-muted hover:text-ink"
            >
              免责声明
            </Link>
          </div>
        </nav>

        <div className="ml-auto flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <AccountMenu />
          <Link
            href={ROUTES.disclaimer}
            className="tap whitespace-nowrap border border-line px-2.5 py-1.5 text-[11px] text-muted"
          >
            免责
          </Link>
        </div>
      </div>
    </header>
  );
}
