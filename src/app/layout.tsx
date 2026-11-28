import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { MobileTabBar } from "@/components/shell/MobileTabBar";
import { ServiceWorkerRegistrar } from "@/components/shell/ServiceWorkerRegistrar";

export const metadata: Metadata = {
  title: {
    default: "EXERCISE · 健身知识原型",
    template: "%s · EXERCISE",
  },
  description:
    "人体肌肉、健身器械、健身用餐、健身日志——四大方向的内容骨架原型。内容仅供学习参考，非医疗建议。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B0B0C",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-dvh bg-bg text-ink antialiased">
        {/* 跳过导航：键盘用户第一个 Tab 就能跳过 5 个导航项直奔正文 */}
        <a href="#main" className="skip-link">
          跳到主内容
        </a>
        <SiteHeader />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-page px-5 pb-28 pt-9 outline-none md:pb-16"
        >
          {children}
        </main>
        <SiteFooter />
        <MobileTabBar />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
