import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { GET } from "@/app/api/health/route";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

/**
 * 健康检查与线上巡检（M15-2）的「防悄悄失效」检测。
 * 口径见 docs/37-slo.md：/api/health 只证明壳活着，不碰数据库；巡检脚本不依赖 secret。
 */
describe("健康检查 /api/health", () => {
  it("返回 200 + JSON：ok / version / build / time 齐全，且禁止缓存", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const json = (await res.json()) as Record<string, unknown>;
    const pkg = JSON.parse(read("package.json")) as { version: string };
    expect(json.ok).toBe(true);
    expect(json.service).toBe("exercise-journal");
    expect(json.version).toBe(pkg.version);
    expect(typeof json.build).toBe("string");
    expect(Number.isNaN(Date.parse(String(json.time)))).toBe(false);
  });

  it("线上巡检脚本、定时工作流与 SLO 文档都存在且互相引用", () => {
    const smoke = read("scripts/smoke-live.mjs");
    expect(smoke).toContain("https://www.exercise-journal.com");
    expect(smoke).toContain("/api/health");
    expect(smoke).toContain("--expect-build");
    expect(smoke).toContain("这页还没长出来"); // 404 兜底页识别
    const wf = read(".github/workflows/smoke-live.yml");
    expect(wf).toContain("cron:");
    expect(wf).toContain("smoke-live.mjs");
    expect(wf).toContain("workflow_dispatch");
    const slo = read("docs/37-slo.md");
    expect(slo).toContain("/api/health");
    expect(slo).toContain("smoke-live");
    expect(slo).toContain("SLO");
  });
});
