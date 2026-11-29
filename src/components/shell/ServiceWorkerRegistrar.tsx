"use client";

import { useEffect } from "react";

/**
 * 注册 Service Worker（M4-1）。
 *
 * 只在生产构建里注册：开发模式下 SW 会把 `_next/static` 缓存起来，
 * 改一行代码刷新还是旧的，热更新直接失效——这是最容易被当成"代码没生效"的坑。
 *
 * 注册失败**不打扰用户**：PWA 是加分项，不是使用前提。
 *
 * 另外处理「部署之后页面还跑着旧 JS」：新版 SW 用 skipWaiting 立刻接管时，
 * controllerchange 会触发，此时自动刷新一次页面拿到新代码。
 * 首次安装（本来没有 controller）不刷新，否则每个新用户都会无故闪一下。
 * 这正是 2026-11-29 那次「本地已修、线上也是新版，用户浏览器却还报旧文案」的收口动作。
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    // 进页面时是不是已经有一个 SW 在控制着：决定 controllerchange 要不要刷新
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;

    const onControllerChange = () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const register = () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error: unknown) => {
        console.warn("[sw] 注册失败：", error);
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  return null;
}
