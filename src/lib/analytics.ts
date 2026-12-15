/**
 * M15-1 匿名访问统计（第一方、无第三方脚本）。
 *
 * 目标只回答四个问题：本周多少人、多少人试记、多少人登录、多少人记了第二次；
 * 以及按 `utm_campaign` 归因「哪条笔记带来多少访问 / 试记 / 登录」。
 *
 * 隐私红线（与 src/app/privacy/page.tsx 的「匿名访问统计」一节逐条对应，改这里要回去改文案）：
 * 1. 不存 IP、不存设备指纹、不存邮箱；只存浏览器本地生成的一个随机匿名 id（`anon_` + 16 hex）。
 * 2. 不存用户输入：`workout_logged` 只带一个 `total`（累计记录数），不带动作、重量、日期、备注。
 * 3. 不引第三方脚本、不加载外链：事件发到**同源** `POST /api/track`，由服务端写 Supabase。
 * 4. 可退出：`NEXT_PUBLIC_ANALYTICS=off` 整站关闭；浏览器 DNT 生效；localhost 默认不发；
 *    清掉 `exercise.aid.v1`（localStorage）与 `exercise_aid`（cookie）即可断开后续所有关联。
 * 5. 统计失败绝不影响主流程：这里所有浏览器 API 调用都包了 try/catch，发不出去就静默放弃。
 *
 * 为什么纯函数都放这个文件：`analytics-server.ts` 与单元测试要复用同一套校验，
 * 两处各写一份校验迟早对不上（服务端放行、客户端拒绝，或反过来）。
 */

export const ANALYTICS_AID_KEY = "exercise.aid.v1";
export const ANALYTICS_UTM_KEY = "exercise.utm.v1";
export const ANALYTICS_AID_COOKIE = "exercise_aid";
/** UTM 归因窗口：30 天内最后一次带 utm 的访问算数。 */
export const ANALYTICS_UTM_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ANALYTICS_MAX_PATH = 160;
export const ANALYTICS_MAX_UTM = 64;
export const ANALYTICS_MAX_TOTAL = 100_000;
export const ANALYTICS_ANON_RE = /^[A-Za-z0-9_-]{6,64}$/;

export type AnalyticsEventName = "page_view" | "workout_logged" | "login";

export interface AnalyticsUtm {
  source?: string;
  medium?: string;
  campaign?: string;
}

export interface AnalyticsPayload {
  event: AnalyticsEventName;
  anonId: string;
  path: string;
  utm?: AnalyticsUtm;
  meta?: Record<string, number>;
}

/** 匿名 id 的形状：与 0006 迁移里的 `check (anon_id ~ '^[A-Za-z0-9_-]{6,64}$')` 保持一致。 */
export function isValidAnonId(value: unknown): value is string {
  return typeof value === "string" && ANALYTICS_ANON_RE.test(value);
}

/** 单个 utm 值：去控制字符、去首尾空格、截到 64 字符；空串算没有。 */
export function cleanUtmValue(raw: string | null | undefined): string | undefined {
  if (typeof raw !== "string") return undefined;
  // eslint-disable-next-line no-control-regex -- 就是要删控制字符
  const value = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, ANALYTICS_MAX_UTM);
  return value.length > 0 ? value : undefined;
}

/** 从 `location.search` 里取 utm_*；三个都没有返回 null（不归因）。 */
export function extractUtm(search: string): AnalyticsUtm | null {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }
  const source = cleanUtmValue(params.get("utm_source"));
  const medium = cleanUtmValue(params.get("utm_medium"));
  const campaign = cleanUtmValue(params.get("utm_campaign"));
  if (!source && !medium && !campaign) return null;
  return {
    ...(source ? { source } : {}),
    ...(medium ? { medium } : {}),
    ...(campaign ? { campaign } : {}),
  };
}

/**
 * 归一化路径：去掉 query / hash、保证以 `/` 开头、截到 160 字符。
 * 只记路径本身，不记 query 串——query 里可能带别人的邮箱或 token。
 */
export function normalizePath(raw: string): string {
  const noQuery = (raw || "/").split(/[?#]/)[0] || "/";
  const path = noQuery.startsWith("/") ? noQuery : `/${noQuery}`;
  return path.slice(0, ANALYTICS_MAX_PATH);
}

/**
 * 解析 localStorage 里存的 UTM（`{source,medium,campaign,ts}`）。
 * 过期、形状不对、时钟被拨回都当没有——宁可不归因，也不把旧笔记的功劳记给新笔记。
 */
export function readStoredUtm(raw: string | null, now: number = Date.now()): AnalyticsUtm | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      ts?: unknown;
      source?: unknown;
      medium?: unknown;
      campaign?: unknown;
    };
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.ts !== "number" || !Number.isFinite(parsed.ts)) return null;
    if (now - parsed.ts > ANALYTICS_UTM_TTL_MS || parsed.ts > now + 60_000) return null;
    const source = cleanUtmValue(typeof parsed.source === "string" ? parsed.source : null);
    const medium = cleanUtmValue(typeof parsed.medium === "string" ? parsed.medium : null);
    const campaign = cleanUtmValue(typeof parsed.campaign === "string" ? parsed.campaign : null);
    if (!source && !medium && !campaign) return null;
    return {
      ...(source ? { source } : {}),
      ...(medium ? { medium } : {}),
      ...(campaign ? { campaign } : {}),
    };
  } catch {
    return null;
  }
}

/** 归因优先级：本次落地 URL 上的 utm 覆盖已存的（新笔记重新归因）。 */
export function resolveUtm(search: string, stored: AnalyticsUtm | null): AnalyticsUtm | null {
  return extractUtm(search) ?? stored;
}

/**
 * 组装一条事件负载（纯函数，单测与浏览器共用）。
 * 非法 anonId / 空事件返回 null——发出去也会被服务端 400 拒掉，不如前端就拦。
 */
export function buildPayload(input: {
  event: AnalyticsEventName;
  anonId: string;
  pathname: string;
  search?: string;
  storedUtm?: AnalyticsUtm | null;
  meta?: Record<string, number>;
}): AnalyticsPayload | null {
  if (!isValidAnonId(input.anonId)) return null;
  const utm = resolveUtm(input.search ?? "", input.storedUtm ?? null);
  const metaKeys = input.meta
    ? Object.keys(input.meta).filter((k) => typeof input.meta![k] === "number" && Number.isFinite(input.meta![k]))
    : [];
  const meta = metaKeys.length > 0 ? Object.fromEntries(metaKeys.map((k) => [k, input.meta![k]])) : undefined;
  return {
    event: input.event,
    anonId: input.anonId,
    path: normalizePath(input.pathname),
    ...(utm ? { utm } : {}),
    ...(meta ? { meta } : {}),
  };
}

/**
 * 到底发不发（纯函数，便于单测）：
 * - `forceOn`（NEXT_PUBLIC_ANALYTICS=on）：localhost 也发，给本机联调用。
 * - 非本机域名：默认发；`NEXT_PUBLIC_ANALYTICS=off` 在调用方已经拦掉。
 * - localhost / 127.0.0.1 / [::1]：默认不发，避免 e2e 与本地开发污染真实统计。
 * - DNT：浏览器明确要求别追踪就不发。
 * - `preview`（NEXT_PUBLIC_VERCEL_ENV=preview）：预览部署不发，避免和正式站混在一起。
 */
export function shouldTrack(opts: {
  hostname: string;
  doNotTrack?: string | null;
  forceOn?: boolean;
  preview?: boolean;
}): boolean {
  if (opts.preview) return false;
  if (opts.doNotTrack === "1" || opts.doNotTrack === "yes") return false;
  const local =
    opts.hostname === "localhost" ||
    opts.hostname === "127.0.0.1" ||
    opts.hostname === "::1" ||
    opts.hostname === "[::1]";
  if (local) return Boolean(opts.forceOn);
  return true;
}

function analyticsEnv(): { off: boolean; on: boolean; preview: boolean } {
  const flag = (process.env.NEXT_PUBLIC_ANALYTICS ?? "").trim().toLowerCase();
  const vercelEnv = (process.env.NEXT_PUBLIC_VERCEL_ENV ?? "").trim().toLowerCase();
  return { off: flag === "off", on: flag === "on", preview: vercelEnv === "preview" };
}

/** 浏览器侧开关（纯函数 `shouldTrack` 的浏览器包装）。 */
export function analyticsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  const env = analyticsEnv();
  if (env.off) return false;
  const dnt =
    (navigator as Navigator & { doNotTrack?: string | null }).doNotTrack ??
    (window as Window & { doNotTrack?: string | null }).doNotTrack ??
    null;
  return shouldTrack({
    hostname: window.location.hostname,
    doNotTrack: dnt,
    forceOn: env.on,
    preview: env.preview,
  });
}

function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 隐私模式 / 配额满：统计随缘，不影响主流程
  }
}

function randomHex(bytes: number): string {
  try {
    const buf = new Uint8Array(bytes);
    crypto.getRandomValues(buf);
    return Array.from(buf, (byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    let out = "";
    for (let i = 0; i < bytes; i += 1) out += Math.floor(Math.random() * 256).toString(16).padStart(2, "0");
    return out;
  }
}

/**
 * 取（或首次生成）匿名 id。
 * 同时写 localStorage 与 cookie：localStorage 给客户端事件用；cookie 给服务端的两条路用——
 * `/api/track` 不需要，但魔法链接回调 `/auth/callback` 是服务端跳转，只有 cookie 读得到。
 * cookie 不含任何身份信息，只是同一个随机串，Path=/、一年有效、SameSite=Lax。
 */
export function getOrCreateAnonId(): string | null {
  if (typeof window === "undefined") return null;
  const existing = safeLocalGet(ANALYTICS_AID_KEY);
  const id = isValidAnonId(existing) ? existing : `anon_${randomHex(8)}`;
  if (!isValidAnonId(existing)) safeLocalSet(ANALYTICS_AID_KEY, id);
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${ANALYTICS_AID_COOKIE}=${id}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  } catch {
    // cookie 写不了（极少数环境）：页面事件照发，只是魔法链接登录这一条可能归不到同一个匿名 id
  }
  return id;
}

/**
 * 落地时记下 utm（30 天），并返回「本次该用的归因」。
 * 先看本次 search（新笔记优先），没有再看上次存的。
 */
export function rememberUtm(search: string, now: number = Date.now()): AnalyticsUtm | null {
  if (typeof window === "undefined") return null;
  const fresh = extractUtm(search);
  if (fresh) safeLocalSet(ANALYTICS_UTM_KEY, JSON.stringify({ ...fresh, ts: now }));
  return readStoredUtm(safeLocalGet(ANALYTICS_UTM_KEY), now);
}

function sendPayload(payload: AnalyticsPayload): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      // sendBeacon 在页面切走/关闭时也能发出去；同源 POST，不触发 CORS 预检
      if (navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }))) return;
    }
  } catch {
    // 落到下面的 fetch
  }
  try {
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // 统计失败不打扰用户
    });
  } catch {
    // 同上
  }
}

function track(
  event: AnalyticsEventName,
  opts: { pathname?: string; search?: string; meta?: Record<string, number> } = {},
): void {
  try {
    if (!analyticsEnabled()) return;
    const anonId = getOrCreateAnonId();
    if (!anonId) return;
    const search = opts.search !== undefined ? opts.search : window.location.search;
    const storedUtm = rememberUtm(search);
    const payload = buildPayload({
      event,
      anonId,
      pathname: opts.pathname ?? window.location.pathname,
      search,
      storedUtm,
      meta: opts.meta,
    });
    if (payload) sendPayload(payload);
  } catch {
    // 统计永远不能把页面搞崩
  }
}

/** 每次路由变化记一次 page_view。`search` 传当前 `window.location.search`，落地页的 utm 从这里记下。 */
export function trackPageView(pathname: string, search?: string): void {
  track("page_view", { pathname, search });
}

/** 新建一条训练记录成功后调用。`total` 是「含这一条在内的真实记录数」（示例数据不算）。 */
export function trackWorkoutLogged(total: number): void {
  const n = Number.isFinite(total) ? Math.min(ANALYTICS_MAX_TOTAL, Math.max(1, Math.trunc(total))) : 1;
  track("workout_logged", { meta: { total: n } });
}

/** 登录成功后调用（验证码 / 密码两条路；魔法链接那条在服务端回调里记）。 */
export function trackLogin(): void {
  track("login");
}
