import { describe, expect, it } from "vitest";

import {
  DIAGNOSTICS_REPORT_VERSION,
  buildDiagnosticsReport,
  diagnosticsFileName,
  serializeDiagnosticsReport,
} from "@/features/diagnostics/report";
import type { TelemetrySnapshot } from "@/lib/telemetry";

const snapshot: TelemetrySnapshot = {
  enabled: true,
  spans: [],
  errors: [],
  aggregates: [],
  at: Date.parse("2026-12-01T13:35:00.000Z"),
};

describe("诊断包：导出的是什么、不是什么", () => {
  it("带版本与 kind，缺省的 meta 一律写 null/unknown 而不是省略", () => {
    const report = buildDiagnosticsReport(snapshot);
    expect(report.kind).toBe("exercise.diagnostics");
    expect(report.version).toBe(DIAGNOSTICS_REPORT_VERSION);
    expect(report.meta).toEqual({ buildId: null, mode: "unknown", url: null, userAgent: null });
    expect(report.telemetry).toBe(snapshot);
  });

  it("meta 有值就原样带上（模式 / 构建号 / 页面）", () => {
    const report = buildDiagnosticsReport(snapshot, {
      buildId: "abc1234",
      mode: "remote",
      url: "https://example.test/diagnostics",
      userAgent: "test-agent",
    });
    expect(report.meta.buildId).toBe("abc1234");
    expect(report.meta.mode).toBe("remote");
    expect(report.meta.url).toBe("https://example.test/diagnostics");
    expect(report.meta.userAgent).toBe("test-agent");
  });

  it("序列化能原样解析回来（贴进 issue 不会少东西）", () => {
    const report = buildDiagnosticsReport(snapshot, { mode: "local" }, "2026-12-01T13:35:00.000Z");
    const text = serializeDiagnosticsReport(report);
    expect(JSON.parse(text)).toEqual(report);
    expect(text).toContain("\n  \"kind\"");
  });

  it("文件名用本地时间，同一天导出两次不会互相覆盖", () => {
    const at = new Date(2026, 11, 1, 9, 5, 3).toISOString();
    expect(diagnosticsFileName(at)).toBe("diagnostics-20261201-090503.json");
  });

  it("时间解析不出来时给 unknown，而不是抛错", () => {
    expect(diagnosticsFileName("not-a-date")).toBe("diagnostics-unknown.json");
  });
});
