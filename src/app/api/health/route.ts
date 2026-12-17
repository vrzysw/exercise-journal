import { NextResponse } from "next/server";

import pkg from "../../../../package.json";

/**
 * 线上健康检查（M15-2）。
 *
 * 用途：「网站现在活着吗、线上跑的是哪一版」需要一个不依赖浏览器、不依赖登录、
 * 也不暴露任何数据的小接口——供 `scripts/smoke-live.mjs` 与 GitHub Actions 定时巡检调用。
 *
 * 约定：
 * - 永远 200 + JSON（只要 Node 进程还活着）；`ok: true` 是给巡检脚本看的稳定字段；
 * - `version` 取 package.json（与页脚 v0.2 同源），`build` 优先取 Vercel 注入的 commit 短哈希
 *   （`VERCEL_GIT_COMMIT_SHA`，线上可与 `git rev-parse --short HEAD` 对照；本地为 "dev"）；
 * - 不查数据库、不调外部服务：这是「壳还活着」的探针，数据库/登录链路的可用性由业务页与
 *   Supabase 自己的状态负责（见 docs/37-slo.md 的口径）；
 * - `cache-control: no-store`：别让 CDN 把「今天健康的响应」缓存成明天的假绿。
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildId(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (sha) return sha.slice(0, 7);
  return process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
}

export function GET(): Response {
  return NextResponse.json(
    {
      ok: true,
      service: "exercise-journal",
      version: pkg.version,
      build: buildId(),
      time: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
