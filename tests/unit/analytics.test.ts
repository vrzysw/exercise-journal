import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  ANALYTICS_AID_COOKIE,
  ANALYTICS_AID_KEY,
  ANALYTICS_MAX_PATH,
  ANALYTICS_UTM_TTL_MS,
  buildPayload,
  cleanUtmValue,
  extractUtm,
  getOrCreateAnonId,
  isValidAnonId,
  normalizePath,
  readStoredUtm,
  rememberUtm,
  resolveUtm,
  shouldTrack,
  trackPageView,
  trackWorkoutLogged,
  type AnalyticsUtm,
} from "@/lib/analytics";
import {
  ingestAnalyticsEvent,
  insertAnalyticsRow,
  parseTrackPayload,
  type AnalyticsRow,
} from "@/lib/analytics-server";

/**
 * M15-1 匿名访问统计的单元测试。
 *
 * 三组：
 * ① 纯函数：UTM 解析/归因、路径归一化、匿名 id 形状、负载组装、开关判断；
 * ② 服务端：白名单校验 + 用注入的 fetch 验证「发给谁、带什么头、失败怎么降级」；
 * ③ 静态守卫：迁移/隐私页/接入点的事实不许悄悄漂移。
 */

const ROOT = resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

// ---------- ① 纯函数 ----------

describe("UTM 解析与归因", () => {
  it("从 query 里取出 utm_*，三个都没有返回 null", () => {
    expect(extractUtm("?utm_source=xiaohongshu&utm_medium=social&utm_campaign=xhs-01-jiqie")).toEqual({
      source: "xiaohongshu",
      medium: "social",
      campaign: "xhs-01-jiqie",
    });
    expect(extractUtm("?utm_source=xiaohongshu")).toEqual({ source: "xiaohongshu" });
    expect(extractUtm("?foo=bar")).toBeNull();
    expect(extractUtm("")).toBeNull();
  });

  it("utm 值去控制字符、截到 64 字符；空串算没有", () => {
    expect(cleanUtmValue("  xhs-01  ")).toBe("xhs-01");
    expect(cleanUtmValue("")).toBeUndefined();
    expect(cleanUtmValue("   ")).toBeUndefined();
    expect(cleanUtmValue(null)).toBeUndefined();
    expect(cleanUtmValue("a".repeat(100))).toHaveLength(64);
    expect(cleanUtmValue("x\u0000y\nz")).toBe("xyz");
  });

  it("本地存的 UTM 30 天内有效，过期 / 未来时间 / 坏形状都当没有", () => {
    const now = 1_800_000_000_000;
    const fresh = JSON.stringify({ source: "xiaohongshu", campaign: "xhs-01", ts: now - 1000 });
    expect(readStoredUtm(fresh, now)).toEqual({ source: "xiaohongshu", campaign: "xhs-01" });
    const expired = JSON.stringify({ source: "xiaohongshu", ts: now - ANALYTICS_UTM_TTL_MS - 1 });
    expect(readStoredUtm(expired, now)).toBeNull();
    const future = JSON.stringify({ source: "xiaohongshu", ts: now + 5 * 60_000 });
    expect(readStoredUtm(future, now)).toBeNull();
    expect(readStoredUtm("{not json", now)).toBeNull();
    expect(readStoredUtm("null", now)).toBeNull();
    expect(readStoredUtm(JSON.stringify({ ts: now, source: "" }), now)).toBeNull();
  });

  it("本次 URL 上的 utm 覆盖本地旧归因（新笔记重新归因）", () => {
    const stored: AnalyticsUtm = { source: "old", campaign: "old-camp" };
    expect(resolveUtm("?utm_campaign=new-camp", stored)).toEqual({ campaign: "new-camp" });
    expect(resolveUtm("?foo=1", stored)).toEqual(stored);
    expect(resolveUtm("", null)).toBeNull();
  });
});

describe("路径与匿名 id", () => {
  it("路径去掉 query/hash、保证以 / 开头、截到 160 字符", () => {
    expect(normalizePath("/promo?utm_source=x#top")).toBe("/promo");
    expect(normalizePath("promo")).toBe("/promo");
    expect(normalizePath("")).toBe("/");
    expect(normalizePath(`/${"a".repeat(300)}`)).toHaveLength(ANALYTICS_MAX_PATH);
  });

  it("匿名 id 只接受 6–64 位字母数字下划线短横线", () => {
    expect(isValidAnonId("anon_0123456789abcdef")).toBe(true);
    expect(isValidAnonId("srv_0123456789abcdef")).toBe(true);
    expect(isValidAnonId("abcde")).toBe(false);
    expect(isValidAnonId("a".repeat(65))).toBe(false);
    expect(isValidAnonId("has space in it")).toBe(false);
    expect(isValidAnonId("中文匿名编号")).toBe(false);
    expect(isValidAnonId(null)).toBe(false);
  });
});

describe("事件负载组装", () => {
  it("page_view 带上归一化路径与 utm；没有 utm 时负载里不出现 utm 键", () => {
    const withUtm = buildPayload({
      event: "page_view",
      anonId: "anon_0123456789abcdef",
      pathname: "/promo",
      search: "?utm_source=xiaohongshu&utm_campaign=xhs-01",
    });
    expect(withUtm).toEqual({
      event: "page_view",
      anonId: "anon_0123456789abcdef",
      path: "/promo",
      utm: { source: "xiaohongshu", campaign: "xhs-01" },
    });
    const plain = buildPayload({ event: "page_view", anonId: "anon_0123456789abcdef", pathname: "/about" });
    expect(plain).toEqual({ event: "page_view", anonId: "anon_0123456789abcdef", path: "/about" });
    expect(plain && "utm" in plain).toBe(false);
  });

  it("workout_logged 只带数字 meta；非数字值被丢弃", () => {
    const payload = buildPayload({
      event: "workout_logged",
      anonId: "anon_0123456789abcdef",
      pathname: "/journal/new",
      meta: { total: 2, exercise: "深蹲" as unknown as number, weight: Number.NaN },
    });
    expect(payload).toEqual({
      event: "workout_logged",
      anonId: "anon_0123456789abcdef",
      path: "/journal/new",
      meta: { total: 2 },
    });
  });

  it("非法匿名 id 直接返回 null（不发出去）", () => {
    expect(buildPayload({ event: "login", anonId: "x", pathname: "/login" })).toBeNull();
    expect(buildPayload({ event: "login", anonId: "", pathname: "/login" })).toBeNull();
  });
});

describe("发不发：shouldTrack 开关", () => {
  it("正式域名默认发；localhost/127.0.0.1 默认不发，forceOn 才发", () => {
    expect(shouldTrack({ hostname: "exercise-journal.vercel.app" })).toBe(true);
    expect(shouldTrack({ hostname: "exercise-journal.com" })).toBe(true);
    expect(shouldTrack({ hostname: "localhost" })).toBe(false);
    expect(shouldTrack({ hostname: "127.0.0.1" })).toBe(false);
    expect(shouldTrack({ hostname: "[::1]" })).toBe(false);
    expect(shouldTrack({ hostname: "localhost", forceOn: true })).toBe(true);
  });

  it("DNT 生效；预览部署不发", () => {
    expect(shouldTrack({ hostname: "exercise-journal.vercel.app", doNotTrack: "1" })).toBe(false);
    expect(shouldTrack({ hostname: "exercise-journal.vercel.app", doNotTrack: "yes" })).toBe(false);
    expect(shouldTrack({ hostname: "exercise-journal.vercel.app", doNotTrack: "0" })).toBe(true);
    expect(shouldTrack({ hostname: "exercise-journal.vercel.app", preview: true })).toBe(false);
    expect(shouldTrack({ hostname: "localhost", forceOn: true, preview: true })).toBe(false);
  });
});

describe("浏览器胶水：匿名 id / UTM 记忆（node 下带假 window）", () => {
  it("exports 的键名/ cookie 名与隐私页、迁移口径一致", () => {
    expect(ANALYTICS_AID_KEY).toBe("exercise.aid.v1");
    expect(ANALYTICS_AID_COOKIE).toBe("exercise_aid");
  });

  it("没有 window 时不抛：getOrCreateAnonId / rememberUtm 返回 null，track 不做事", () => {
    expect(getOrCreateAnonId()).toBeNull();
    expect(rememberUtm("?utm_source=x")).toBeNull();
    expect(() => trackPageView("/promo")).not.toThrow();
    expect(() => trackWorkoutLogged(2)).not.toThrow();
  });
});

// ---------- ② 服务端校验与写入 ----------

const VALID_ANON = "anon_0123456789abcdef";

function rowOf(raw: unknown): AnalyticsRow {
  const parsed = parseTrackPayload(raw);
  if (!parsed.ok) throw new Error(`预期合法，实际被拒：${parsed.reason}`);
  return parsed.row;
}

describe("parseTrackPayload 白名单", () => {
  it("收下合法的三种事件，字段对齐 0006 表结构", () => {
    expect(
      rowOf({
        event: "page_view",
        anonId: VALID_ANON,
        path: "/promo?utm_source=x",
        utm: { source: "xiaohongshu", medium: "social", campaign: "xhs-01" },
      }),
    ).toEqual({
      event: "page_view",
      anon_id: VALID_ANON,
      path: "/promo",
      utm_source: "xiaohongshu",
      utm_medium: "social",
      utm_campaign: "xhs-01",
      meta: {},
    });
    expect(rowOf({ event: "login", anonId: VALID_ANON, path: "/login", meta: {} })).toMatchObject({
      event: "login",
      path: "/login",
      meta: {},
    });
    expect(
      rowOf({ event: "workout_logged", anonId: VALID_ANON, path: "/journal/new", meta: { total: 2 } }),
    ).toMatchObject({ event: "workout_logged", meta: { total: 2 } });
  });

  it("缺 path 时归一化为 /；缺 utm 时三列为 null", () => {
    const row = rowOf({ event: "page_view", anonId: VALID_ANON });
    expect(row.path).toBe("/");
    expect(row.utm_source).toBeNull();
    expect(row.utm_medium).toBeNull();
    expect(row.utm_campaign).toBeNull();
  });

  it("拒收：非对象 / 未知事件 / 坏 anonId / 坏 path / 坏 utm / 坏 meta", () => {
    for (const bad of [
      null,
      "string",
      [],
      {},
      { event: "hack", anonId: VALID_ANON },
      { event: "page_view", anonId: "x" },
      { event: "page_view", anonId: "has space in it" },
      { event: "page_view", anonId: VALID_ANON, path: 123 },
      { event: "page_view", anonId: VALID_ANON, utm: "xhs" },
      { event: "page_view", anonId: VALID_ANON, utm: { source: 1 } },
      { event: "page_view", anonId: VALID_ANON, meta: [] },
      { event: "workout_logged", anonId: VALID_ANON, meta: { total: 0 } },
      { event: "workout_logged", anonId: VALID_ANON, meta: { total: 1.5 } },
      { event: "workout_logged", anonId: VALID_ANON, meta: { total: 100_001 } },
      { event: "workout_logged", anonId: VALID_ANON, meta: { total: "2" } },
    ]) {
      const parsed = parseTrackPayload(bad);
      expect(parsed.ok, `应被拒：${JSON.stringify(bad)}`).toBe(false);
    }
  });

  it("meta 白名单：只留 total，且只对 workout_logged 保留；未知键丢弃", () => {
    expect(
      rowOf({
        event: "workout_logged",
        anonId: VALID_ANON,
        meta: { total: 3, note: 999, weight: 60 },
      }).meta,
    ).toEqual({ total: 3 });
    expect(rowOf({ event: "login", anonId: VALID_ANON, meta: { total: 3 } }).meta).toEqual({});
  });

  it("超长 utm 被截到 64 字符而不是拒收", () => {
    const row = rowOf({
      event: "page_view",
      anonId: VALID_ANON,
      utm: { campaign: "c".repeat(100) },
    });
    expect(row.utm_campaign).toHaveLength(64);
  });
});

describe("insertAnalyticsRow / ingestAnalyticsEvent", () => {
  const endpoint = { url: "https://example.supabase.co", key: "k".repeat(40) };

  it("POST 到 /rest/v1/analytics_events：带 apikey + Bearer、Prefer=return=minimal，body 是校验后的行", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} });
      return new Response(null, { status: 201 });
    }) as typeof fetch;

    const result = await ingestAnalyticsEvent(
      { event: "workout_logged", anonId: VALID_ANON, path: "/journal/new", meta: { total: 2 } },
      { fetchImpl, endpoint },
    );

    expect(result).toEqual({ status: 204, stored: true });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://example.supabase.co/rest/v1/analytics_events");
    expect(calls[0].init.method).toBe("POST");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.apikey).toBe(endpoint.key);
    expect(headers.Authorization).toBe(`Bearer ${endpoint.key}`);
    expect(headers.Prefer).toBe("return=minimal");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      event: "workout_logged",
      anon_id: VALID_ANON,
      path: "/journal/new",
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      meta: { total: 2 },
    });
  });

  it("非法事件不碰网络：400 + stored false", async () => {
    let called = 0;
    const fetchImpl = (async () => {
      called += 1;
      return new Response(null, { status: 201 });
    }) as typeof fetch;
    const result = await ingestAnalyticsEvent({ event: "hack", anonId: VALID_ANON }, { fetchImpl, endpoint });
    expect(result.status).toBe(400);
    expect(result.stored).toBe(false);
    expect(called).toBe(0);
  });

  it("写入失败（500 / 网络抛错 / 没配置端点）不抛、不返回 5xx，只是 stored=false", async () => {
    const failing = (async () => new Response("nope", { status: 500 })) as typeof fetch;
    expect(
      await ingestAnalyticsEvent({ event: "page_view", anonId: VALID_ANON }, { fetchImpl: failing, endpoint }),
    ).toEqual({ status: 204, stored: false });

    const throwing = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    expect(
      await ingestAnalyticsEvent({ event: "page_view", anonId: VALID_ANON }, { fetchImpl: throwing, endpoint }),
    ).toEqual({ status: 204, stored: false });

    expect(
      await insertAnalyticsRow(rowOf({ event: "page_view", anonId: VALID_ANON }), { endpoint: null }),
    ).toBe(false);
  });
});

// ---------- ③ 静态守卫 ----------

describe("接入点与迁移的静态守卫", () => {
  const migration = read("supabase/migrations/0006_analytics.sql");
  const layout = read("src/app/layout.tsx");
  const route = read("src/app/api/track/route.ts");
  const callback = read("src/app/auth/callback/route.ts");
  const loginForm = read("src/features/account/LoginForm.tsx");
  const workoutForm = read("src/features/journal/WorkoutForm.tsx");
  const privacy = read("src/app/privacy/page.tsx");

  it("根布局挂了 AnalyticsBeacon，且它按路由变化打 page_view", () => {
    expect(layout).toContain("<AnalyticsBeacon />");
    expect(read("src/components/shell/AnalyticsBeacon.tsx")).toContain("trackPageView(pathname");
  });

  it("三个事件都有接入点：page_view（根布局）、workout_logged（新建训练成功）、login（密码/验证码 + 回调）", () => {
    expect(workoutForm).toContain("trackWorkoutLogged(");
    expect(workoutForm).toContain("isDemoId");
    // 编辑分支不记；只在 createWorkout 之后
    const createIdx = workoutForm.indexOf("const created = await createWorkout(input);");
    const trackIdx = workoutForm.indexOf("trackWorkoutLogged(");
    expect(createIdx).toBeGreaterThan(0);
    expect(trackIdx).toBeGreaterThan(createIdx);
    expect(loginForm.match(/trackLogin\(\)/g)?.length).toBeGreaterThanOrEqual(2);
    expect(callback).toContain("ingestAnalyticsEvent");
    expect(callback).toContain("ANALYTICS_AID_COOKIE");
  });

  it("route 是薄包装：POST 解析 JSON → ingest → 204/400", () => {
    expect(route).toContain("export async function POST");
    expect(route).toContain("ingestAnalyticsEvent");
    expect(route).toContain("400");
    expect(route).toContain("204");
  });

  it("迁移：RLS + 只开 INSERT 策略 + 无 SELECT 策略 + 读聚合走 security definer", () => {
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("for insert to anon, authenticated");
    expect(migration).not.toMatch(/for\s+select/i);
    expect(migration).not.toMatch(/for\s+update/i);
    expect(migration).not.toMatch(/for\s+delete/i);
    expect(migration).toContain("security definer");
    expect(migration).toContain("revoke all on table public.analytics_events");
    expect(migration).toContain("grant insert on table public.analytics_events");
    expect(migration).toContain("analytics_summary");
  });

  it("隐私页如实写了匿名统计的要点（而不是继续声称「没有任何行为埋点」）", () => {
    expect(privacy).not.toContain("没有任何行为埋点");
    expect(privacy).toContain("匿名访问统计");
    expect(privacy).toContain("analytics_events");
    expect(privacy).toContain(ANALYTICS_AID_KEY);
    expect(privacy).toContain(ANALYTICS_AID_COOKIE);
    expect(privacy).toContain("不存 IP");
  });
});
