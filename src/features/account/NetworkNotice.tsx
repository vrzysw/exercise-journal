"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";

import { ROUTES } from "@/lib/routes";
import {
  SLOW_THRESHOLDS_MS,
  slowStreaks,
  snapshotTelemetry,
  subscribeTelemetry,
  type SpanKind,
} from "@/lib/telemetry";

import { shouldShowNetworkNotice } from "./network-notice";

/**
 * 「网络有点慢」提示条（M5-5）。
 *
 * 为什么宁可少打扰：一次慢可能是冷启动、可能是这一秒在下载，弹提示只会让人以为坏了。
 * 所以只在**同一种操作连续 3 次**都超过阈值时才亮；恢复一次正常立刻消失。
 *
 * 为什么不遮罩、不弹窗：它只是背景信息，用户可能正填到一半——
 * 挡住表单比慢本身更糟。提示放在日志页顶部，属于正常文档流。
 *
 * 为什么不和离线角标叠加：真断网时 `navigator.onLine` 的角标更准确；
 * 这里只负责「网还在，但慢得离谱」。
 */

const KIND_LABEL: Record<SpanKind, string> = {
  read: "读取",
  write: "写入",
  auth: "登录检查",
  sync: "同步",
  transfer: "导入导出",
  ui: "界面",
};

export function NetworkNotice() {
  const snapshot = useSyncExternalStore(subscribeTelemetry, snapshotTelemetry, snapshotTelemetry);
  const streak = useMemo(() => slowStreaks(snapshot.spans)[0] ?? null, [snapshot]);

  const [visible, setVisible] = useState(false);
  const lastShownAt = useRef(0);

  useEffect(() => {
    const show = shouldShowNetworkNotice({
      streak,
      visible,
      lastShownAt: lastShownAt.current,
      now: Date.now(),
    });

    if (show && !visible) {
      lastShownAt.current = Date.now();
      setVisible(true);
    } else if (!show && visible) {
      setVisible(false);
    }
  }, [streak, visible]);

  if (!visible || !streak) return null;

  const threshold = SLOW_THRESHOLDS_MS[streak.kind];

  return (
    <div
      role="status"
      data-network-notice
      className="border border-accent/40 border-l-2 bg-accent/[0.08] px-4 py-3"
    >
      <p className="text-[12px] leading-relaxed text-ink">
        <b className="text-accent">网络有点慢</b>：最近 {streak.count} 次{KIND_LABEL[streak.kind]}
        都超过 {threshold} ms（最近一次 {Math.round(streak.ms)} ms）。
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
        数据可能迟到，但不会丢；断网时记的仍会排队，联网后自动补。别因为慢就重复点保存。
        <Link href={ROUTES.diagnostics} className="ml-1 underline underline-offset-2 hover:text-accent">
          看诊断
        </Link>
      </p>
    </div>
  );
}
