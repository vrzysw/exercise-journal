"use client";

import { useEffect } from "react";

/**
 * Sentry Loader 的客户端注入器（M5-6）。
 *
 * 为什么不在 `<head>` 里直接写同步 `<script src>`：Loader 会在解析期往 `<head>`
 * 里塞 SDK 脚本，React 水合时发现服务端 HTML 与客户端不一致（#418），会把整棵树
 * 重渲染，`<html data-theme>` 被冲掉——浅色主题随之失效（2026-12-17 线上实测）。
 * 改到水合之后再注入：Loader 仍能接住此后所有错误，首帧主题脚本则不再被打断。
 * `window.sentryOnLoad` 的回调已由 layout 里的内联 init 片段先挂好。
 */
export function SentryLoader({ src }: { src: string }) {
  useEffect(() => {
    if (!src) return;
    if (document.querySelector(`script[src="${CSS.escape(src)}"]`)) return;
    const script = document.createElement("script");
    script.src = src;
    script.crossOrigin = "anonymous";
    script.async = true;
    document.head.appendChild(script);
  }, [src]);

  return null;
}
