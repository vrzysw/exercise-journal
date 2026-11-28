"use client";

import { useEffect } from "react";

/**
 * 注册 Service Worker（M4-1）。
 *
 * 只在生产构建里注册：开发模式下 SW 会把 `_next/static` 缓存起来，
 * 改一行代码刷新还是旧的，热更新直接失效——这是最容易被当成"代码没生效"的坑。
 *
 * 注册失败**不打扰用户**：PWA 是加分项，不是使用前提。
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const register = () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error: unknown) => {
        console.warn("[sw] 注册失败：", error);
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
