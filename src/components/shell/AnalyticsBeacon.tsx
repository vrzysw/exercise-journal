"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { trackPageView } from "@/lib/analytics";

/**
 * 挂在根布局里的无渲染组件：每次路由变化记一次匿名 `page_view`。
 *
 * 为什么用 `usePathname` 而不是在服务端记：App Router 的静态页在构建期就渲染完了，
 * 服务端拿不到真实访问；客户端挂载后再打点，也才能把落地 URL 上的 utm 带进去。
 * 为什么不用 `useSearchParams`：那会要求页面外面包一层 Suspense（静态页会被迫退成动态），
 * 这里直接读 `window.location.search`，落地页那一次同样能拿到 utm。
 *
 * 是否真的发出去由 `trackPageView` 里的开关决定（localhost / DNT / 预览 / 关闭标记都不发）。
 */
export function AnalyticsBeacon(): null {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    trackPageView(pathname, window.location.search);
  }, [pathname]);

  return null;
}
