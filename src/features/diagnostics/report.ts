import type { TelemetrySnapshot } from "@/lib/telemetry";

/**
 * 诊断包（M5-4）。
 *
 * 为什么要有「文件」而不是只做一个页面：用户报问题时，本鱼不在他那台机器上。
 * 一份能下载、能贴进 issue 的 JSON，比「你打开控制台看看」有用得多。
 *
 * 这份文件只装**已经在本机内存里的读数**——不额外发任何请求，也不含记录内容
 * （训练/饮食/体重一条都不在里面，只有操作的 label 与耗时）。所以它可以随手发出去。
 */

export const DIAGNOSTICS_REPORT_VERSION = 1 as const;

export type DiagnosticsMode = "local" | "remote" | "unknown";

export interface DiagnosticsMeta {
  /** 构建号（页脚那个）；服务端渲染时读不到，导出时从客户端读 */
  buildId: string | null;
  /** 本机模式 / 云端模式 / 还没判定出来 */
  mode: DiagnosticsMode;
  /** 导出时所在页面，便于对照是哪一屏出的问题 */
  url: string | null;
  userAgent: string | null;
}

export interface DiagnosticsReport {
  kind: "exercise.diagnostics";
  version: typeof DIAGNOSTICS_REPORT_VERSION;
  at: string;
  meta: DiagnosticsMeta;
  telemetry: TelemetrySnapshot;
}

export function buildDiagnosticsReport(
  snapshot: TelemetrySnapshot,
  meta: Partial<DiagnosticsMeta> = {},
  at: string = new Date().toISOString(),
): DiagnosticsReport {
  return {
    kind: "exercise.diagnostics",
    version: DIAGNOSTICS_REPORT_VERSION,
    at,
    meta: {
      buildId: meta.buildId ?? null,
      mode: meta.mode ?? "unknown",
      url: meta.url ?? null,
      userAgent: meta.userAgent ?? null,
    },
    telemetry: snapshot,
  };
}

export function serializeDiagnosticsReport(report: DiagnosticsReport): string {
  return JSON.stringify(report, null, 2);
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** 文件名带本地时间：同一天导出两次不会互相覆盖，也一眼知道是哪次。 */
export function diagnosticsFileName(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "diagnostics-unknown.json";
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(
    d.getMinutes(),
  )}${pad(d.getSeconds())}`;
  return `diagnostics-${stamp}.json`;
}
