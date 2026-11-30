"use client";

import { useEffect, useState } from "react";

/**
 * 注册 Service Worker（M4-1）。
 *
 * 只在生产构建里注册：开发模式下 SW 会把 `_next/static` 缓存起来，
 * 改一行代码刷新还是旧的，热更新直接失效——这是最容易被当成"代码没生效"的坑。
 *
 * 注册失败**不打扰用户**：PWA 是加分项，不是使用前提。
 *
 * 部署之后页面还跑着旧 JS 怎么办（docs/17 #11）：
 * 新版 SW 用 skipWaiting 立刻接管时会触发 `controllerchange`。
 * 早先的做法是**直接自动刷新**——问题是用户可能正在填「记一笔」的表单，
 * 一刷新就全没了（比看到旧文案更糟）。现在改成**问一声**：
 * 底部出现一条「有新版本，点这里刷新」，想刷的人点它，写表单的人点「先不刷新」。
 * 首次安装（本来没有 controller）仍然什么都不显示，否则每个新用户都会无故看到一条提示。
 */
export function ServiceWorkerRegistrar() {
  const [updateReady, setUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    // 进页面时是不是已经有一个 SW 在控制着：决定 controllerchange 要不要提示
    const hadController = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (!hadController) return;
      setUpdateReady(true);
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

  if (!updateReady || dismissed) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-16 z-50 mx-auto w-[min(92vw,520px)] border border-accent/60 bg-surface/95 px-4 py-3 backdrop-blur-sm md:bottom-6"
      data-sw-update
      role="status"
    >
      <p className="text-[12px] text-text">
        有新版本了。刷新一下就能用上——注意：现在填的东西会丢，写完再刷。
      </p>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          data-sw-reload
          className="tap border border-accent/60 px-3 py-1.5 font-mono text-[11px] text-accent"
          onClick={() => window.location.reload()}
        >
          刷新
        </button>
        <button
          type="button"
          data-sw-dismiss
          className="tap border border-line px-3 py-1.5 font-mono text-[11px] text-muted"
          onClick={() => setDismissed(true)}
        >
          先不刷新
        </button>
      </div>
    </div>
  );
}
