import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { MobileTabBar } from "@/components/shell/MobileTabBar";
import { ServiceWorkerRegistrar } from "@/components/shell/ServiceWorkerRegistrar";
import { AnalyticsBeacon } from "@/components/shell/AnalyticsBeacon";
import { sentryInitSnippet, sentryLoaderUrl } from "@/lib/sentry";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { shareMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  // metadataBase 让所有相对图片/链接在分享卡里变成绝对地址（没有它 og:image 是相对路径，微信不认）
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s · EXERCISE",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  ...shareMetadata({ title: SITE_TITLE, description: SITE_DESCRIPTION, url: "/" }),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#080706",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const sentryLoader = sentryLoaderUrl();

  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {/*
          主题要在**首帧之前**定好（docs/17 #20）：这段脚本同步执行，
          读 localStorage 或系统偏好后直接写 data-theme。
          放到 React 里做，会先画一帧深色再跳浅色，看起来像闪屏。
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("exercise.theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme="dark";}})();`,
          }}
        />
        {/*
          Sentry Loader（M5-6）：没配 NEXT_PUBLIC_SENTRY_LOADER_URL 就完全不注入。
          先放 init 回调、再放 loader —— loader 拉完 SDK 会调 window.sentryOnLoad。
        */}
        {sentryLoader ? (
          <>
            <script dangerouslySetInnerHTML={{ __html: sentryInitSnippet() }} />
            {/*
              这条必须是同步外链：Loader 的职责就是在其余脚本之前先接住错误，
              交给 next/script 的 defer 就失去意义了。它本身很小，体积另由
              check:budget 的外链清单记账（budgets.json: externalScriptMax/Kb）。
            */}
            {/* eslint-disable-next-line @next/next/no-sync-scripts -- Sentry Loader 需要尽早执行，见上 */}
            <script src={sentryLoader} crossOrigin="anonymous" />
          </>
        ) : null}
      </head>
      <body className="min-h-dvh text-ink antialiased">
        {/* 全站氛围背景：细网格 + 暖橙辉光，固定层不拦事件（/promo 自带舞台，会隐藏本层） */}
        <div className="site-bg" aria-hidden="true">
          <div className="site-bg__grid" />
          <div className="site-bg__glow site-bg__glow--a" />
          <div className="site-bg__glow site-bg__glow--b" />
        </div>
        {/* 跳过导航：键盘用户第一个 Tab 就能跳过 5 个导航项直奔正文 */}
        <a href="#main" className="skip-link">
          跳到主内容
        </a>
        <SiteHeader />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-page px-5 pb-28 pt-9 outline-none sm:px-8 md:pb-16 lg:px-10 2xl:px-12"
        >
          {children}
        </main>
        <SiteFooter />
        <MobileTabBar />
        <ServiceWorkerRegistrar />
        <AnalyticsBeacon />
      </body>
    </html>
  );
}
