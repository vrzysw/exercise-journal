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
        <SiteHeader />
          <main className="mx-auto w-full max-w-page px-5 pb-28 pt-9 md:pb-16">{children}</main>
          <SiteFooter />
          <MobileTabBar />
          <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
