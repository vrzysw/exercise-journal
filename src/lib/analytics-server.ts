/**
 * 匿名访问统计的服务端一半：校验 → 用 anon key 写 `analytics_events`（只 INSERT）。
 *
 * 为什么不让客户端直接写 Supabase：
 * 1. 服务端才能保证「只收白名单字段」——客户端只往 `/api/track` 发，服务端重新校验一遍，
 *    避免有人绕过前端往表里塞任意 jsonb / 超长字段；
 * 2. 事件接口与数据源解耦：以后换统计后端只改这个文件，不重发客户端；
 * 3. 不把 Supabase 当成公开的埋点接收器：anon key 本来就公开，但表只开 INSERT 策略、不给 SELECT。
 *
 * 写失败怎么办：**吞掉并返回 204**。统计是旁路，不能因为数据库抖一下就让用户看到报错；
 * 调用方（route / auth callback）也不需要区分。
 *
 * 校验规则与 0006 迁移里的 check 约束、`src/lib/analytics.ts` 的纯函数保持一致。
 */

import { cleanUtmValue, isValidAnonId, normalizePath, type AnalyticsEventName } from "./analytics";
import { SUPABASE_ANON_KEY, SUPABASE_URL, hasSupabaseEnv } from "./supabase/env";

export type { AnalyticsEventName };

export interface AnalyticsRow {
  event: AnalyticsEventName;
  anon_id: string;
  path: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  meta: Record<string, number>;
}

export interface AnalyticsEndpoint {
  url: string;
  key: string;
}

export interface AnalyticsRequestOptions {
  fetchImpl?: typeof fetch;
  /** 不传 = 用环境变量里的 Supabase；传 null = 强制不发（测试/本地无配置）。 */
  endpoint?: AnalyticsEndpoint | null;
}

export type ParseResult = { ok: true; row: AnalyticsRow } | { ok: false; reason: string };

const EVENTS: readonly AnalyticsEventName[] = ["page_view", "workout_logged", "login"];

function isAnalyticsEvent(value: unknown): value is AnalyticsEventName {
  return typeof value === "string" && (EVENTS as readonly string[]).includes(value);
}

function endpointFromEnv(): AnalyticsEndpoint | null {
  if (!hasSupabaseEnv()) return null;
  return { url: SUPABASE_URL.replace(/\/+$/, ""), key: SUPABASE_ANON_KEY };
}

/**
 * 把 `/api/track` 收到的任意 JSON 校验成一行合法事件。
 * 白名单字段：
 * - 必填：event（三选一）、anonId（^[A-Za-z0-9_-]{6,64}$）；
 * - 可选：path（归一化到 ≤160 字符）、utm{source,medium,campaign}（各 ≤64 字符）；
 * - 可选：meta 只认 `{ total }`（1..100000 的整数，仅 workout_logged 保留），其余键丢弃。
 */
export function parseTrackPayload(raw: unknown): ParseResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: "not_object" };
  }
  const rec = raw as Record<string, unknown>;

  if (!isAnalyticsEvent(rec.event)) return { ok: false, reason: "bad_event" };
  if (!isValidAnonId(rec.anonId)) return { ok: false, reason: "bad_anon_id" };
  if (rec.path !== undefined && typeof rec.path !== "string") return { ok: false, reason: "bad_path" };

  let source: string | null = null;
  let medium: string | null = null;
  let campaign: string | null = null;
  if (rec.utm !== undefined) {
    if (typeof rec.utm !== "object" || rec.utm === null || Array.isArray(rec.utm)) {
      return { ok: false, reason: "bad_utm" };
    }
    const utm = rec.utm as Record<string, unknown>;
    for (const key of ["source", "medium", "campaign"] as const) {
      if (utm[key] !== undefined && typeof utm[key] !== "string") return { ok: false, reason: "bad_utm" };
    }
    source = cleanUtmValue(typeof utm.source === "string" ? utm.source : null) ?? null;
    medium = cleanUtmValue(typeof utm.medium === "string" ? utm.medium : null) ?? null;
    campaign = cleanUtmValue(typeof utm.campaign === "string" ? utm.campaign : null) ?? null;
  }

  let meta: Record<string, number> = {};
  if (rec.meta !== undefined) {
    if (typeof rec.meta !== "object" || rec.meta === null || Array.isArray(rec.meta)) {
      return { ok: false, reason: "bad_meta" };
    }
    const m = rec.meta as Record<string, unknown>;
    if (m.total !== undefined) {
      if (
        typeof m.total !== "number" ||
        !Number.isInteger(m.total) ||
        m.total < 1 ||
        m.total > 100_000
      ) {
        return { ok: false, reason: "bad_meta" };
      }
      // total 只对「新建训练」有意义；别的 事件带它也没用，不存
      if (rec.event === "workout_logged") meta = { total: m.total };
    }
  }

  return {
    ok: true,
    row: {
      event: rec.event,
      anon_id: rec.anonId,
      path: normalizePath(typeof rec.path === "string" ? rec.path : "/"),
      utm_source: source,
      utm_medium: medium,
      utm_campaign: campaign,
      meta,
    },
  };
}

/**
 * 用 anon key 往 `analytics_events` 插一行（PostgREST）。
 * 返回是否写入成功；任何失败都不抛。RLS 只给了 INSERT，所以即使 key 泄露也读不到明细。
 */
export async function insertAnalyticsRow(
  row: AnalyticsRow,
  opts: AnalyticsRequestOptions = {},
): Promise<boolean> {
  const endpoint = opts.endpoint === undefined ? endpointFromEnv() : opts.endpoint;
  if (!endpoint) return false;
  const fetchImpl = opts.fetchImpl ?? fetch;
  try {
    const res = await fetchImpl(`${endpoint.url}/rest/v1/analytics_events`, {
      method: "POST",
      headers: {
        apikey: endpoint.key,
        Authorization: `Bearer ${endpoint.key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface IngestResult {
  /** 204 = 已接收（写没写进去看 stored）；400 = 事件不合法。 */
  status: 204 | 400;
  stored: boolean;
  reason?: string;
}

/** `/api/track` 与 `/auth/callback` 共用的入口：校验 + 写入。永不抛异常。 */
export async function ingestAnalyticsEvent(
  raw: unknown,
  opts: AnalyticsRequestOptions = {},
): Promise<IngestResult> {
  const parsed = parseTrackPayload(raw);
  if (!parsed.ok) return { status: 400, stored: false, reason: parsed.reason };
  const stored = await insertAnalyticsRow(parsed.row, opts);
  return { status: 204, stored };
}
