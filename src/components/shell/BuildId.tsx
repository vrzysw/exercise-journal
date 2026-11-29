"use client";

import { useEffect, useState } from "react";

/**
 * 页脚构建号。
 *
 * 为什么要做成客户端组件：`next.config.mjs` 的 `env` 只会把值内联进**客户端**包，
 * 服务端渲染时 `process.env.NEXT_PUBLIC_BUILD_ID` 是空的（2026-11-29 实测：SSR 出来是 `v0.1 · `）。
 * 所以这里等服务端渲染完成后再显示，初始给「…」——避免 hydration 前后不一致。
 */
export function BuildId() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const id = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

  return (
    <span className="font-mono text-[11px]" data-build-id>
      v0.1 · {mounted ? id : "…"}
    </span>
  );
}
