"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report";

/**
 * 根级错误边界（阶段二 M0-3）。
 *
 * 它只在**根布局自己崩了**的时候接管（next 会把整个 html 交给它重画），
 * 所以这里必须自己写 <html>/<body>，而且不能依赖 globals.css —— 样式一律内联。
 * 语气刻意更硬一点：走到这一步说明壳子有 bug，用户能做的只有刷新回首页。
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error, { where: "app/global-error", digest: error.digest });
  }, [error]);

  const shell: React.CSSProperties = {
    margin: 0,
    minHeight: "100dvh",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: "1.25rem",
    padding: "2.5rem 1.5rem",
    background: "#0B0B0C",
    color: "#EDEDED",
    fontFamily:
      'system-ui, -apple-system, "Segoe UI", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  };

  const kicker: React.CSSProperties = {
    margin: 0,
    fontSize: "11px",
    letterSpacing: "0.22em",
    textTransform: "uppercase",
    color: "#C6F24E",
  };

  const title: React.CSSProperties = {
    margin: 0,
    fontSize: "clamp(1.9rem, 6vw, 3rem)",
    fontWeight: 900,
    lineHeight: 1.05,
    letterSpacing: "-0.02em",
  };

  const body: React.CSSProperties = {
    margin: 0,
    maxWidth: "30rem",
    fontSize: "14px",
    lineHeight: 1.7,
    color: "#9A9A9A",
  };

  const actions: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: "0.75rem" };

  const primary: React.CSSProperties = {
    display: "inline-block",
    border: "1px solid #C6F24E",
    background: "#C6F24E",
    color: "#0B0B0C",
    padding: "0.6rem 1rem",
    fontSize: "13px",
    fontWeight: 700,
    textDecoration: "none",
    cursor: "pointer",
  };

  const secondary: React.CSSProperties = {
    display: "inline-block",
    border: "1px solid #2A2A2E",
    background: "transparent",
    color: "#EDEDED",
    padding: "0.6rem 1rem",
    fontSize: "13px",
    textDecoration: "none",
    cursor: "pointer",
  };

  return (
    <html lang="zh-CN">
      <body style={shell}>
        <p style={kicker}>500 · Fatal</p>
        <h1 style={title}>整个壳子崩了。</h1>
        <p style={body}>
          连页面外框（页头、导航）都没能画出来，说明问题在根布局层。先刷新一次；
          还是这样就回首页，从别的入口进。
        </p>

        <pre
          style={{
            margin: 0,
            maxWidth: "40rem",
            overflowX: "auto",
            borderLeft: "2px solid #C6F24E",
            paddingLeft: "0.75rem",
            fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
            fontSize: "11px",
            lineHeight: 1.7,
            color: "#9A9A9A",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {error.message || "（没有错误信息）"}
          {error.digest ? `\n digest: ${error.digest}` : ""}
        </pre>

        <div style={actions}>
          <button type="button" onClick={reset} style={primary}>
            再试一次
          </button>
          {/*
            eslint-disable-next-line @next/next/no-html-link-for-pages --
            故意用原生 <a>：走到 global-error 说明根布局/客户端路由已经不可信，
            这里需要一次真正的整页刷新（硬导航），Link 的软导航反而可能再次崩。
          */}
          <a href="/" style={secondary}>
            回首页 →
          </a>
        </div>
      </body>
    </html>
  );
}
