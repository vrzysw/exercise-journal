/**
 * 从 Playwright 存下的 storageState 里，把 Supabase 的会话读出来。
 *
 * 为什么需要这个：`tests/e2e/.auth/state.json` 是「某一次登录」的快照。
 * access token 只有 1 小时，过期后云端用例会红得莫名其妙（看着像功能坏了，
 * 其实只是该重新登录）。所以跑之前先把它读出来，用 refresh_token 换一次新 token，
 * 换得到 = 还能用；换不到 = 该重跑了。
 *
 * 为什么放在 `src/lib` 而不是直接写进脚本：这段解析有真实的分支
 * （base64 前缀、分片 cookie、数组形式、字段缺失），值得单测；
 * 脚本只负责「读文件 + 打网络 + 打人话」。
 *
 * 这个文件**不许 import 任何别名或依赖**——它同时被 `node --experimental-strip-types`
 * 直接执行（Node 不认 `@/` 别名，也不做 TS 类型擦除之外的转译）。
 */

/** `@supabase/ssr` 写在 cookie 里的东西。 */
export interface StoredSession {
  /** `sb-<project ref>-auth-token` 里的 project ref */
  projectRef: string;
  /** 已经过期的那个 access token（留着只为打印，不拿来用） */
  accessToken: string | null;
  /** 用来换新 token 的那把钥匙 */
  refreshToken: string;
  /** access token 到期时刻（毫秒时间戳）；cookie 里是秒 */
  expiresAtMs: number | null;
  /** 当时登录的邮箱 */
  email: string | null;
}

/** 一个 cookie 的最小形状（Playwright 的 Cookie 比这个宽，这里只取需要的）。 */
export interface CookieLike {
  name: string;
  value: string;
}

const AUTH_COOKIE = /^(sb-.+)-auth-token(?:\.(\d+))?$/;

interface RawSession {
  access_token?: unknown;
  refresh_token?: unknown;
  expires_at?: unknown;
  user?: { email?: unknown } | null;
}

function decodeValue(value: string): string {
  if (!value.startsWith("base64-")) return value;
  return Buffer.from(value.slice("base64-".length), "base64").toString("utf8");
}

/**
 * 把 storageState 里的 cookies 拼回一条会话。
 *
 * 三种真实存在的形状都要认：
 *   1. 单条 cookie，值是 `base64-<b64(JSON)>`；
 *   2. 同一个名字被拆成 `.0` / `.1`…（token 太大时 `@supabase/ssr` 会分片，只有第 0 片带 `base64-` 前缀）；
 *   3. cookie 里装的是数组（`[{"access_token":…}]`，旧版本）。
 */
export function parseSessionCookie(cookies: readonly CookieLike[]): StoredSession | null {
  const groups = new Map<string, { index: number; parts: { order: number; value: string }[] }>();

  for (const cookie of cookies) {
    const match = AUTH_COOKIE.exec(cookie.name);
    if (!match) continue;
    const [, base, chunkIndexRaw] = match;
    const chunkIndex = chunkIndexRaw === undefined ? -1 : Number(chunkIndexRaw);
    const group = groups.get(base) ?? { index: 0, parts: [] };
    // 不带后缀的主片排在最前面，其余按 .0 .1 .2 升序
    group.parts.push({ order: chunkIndex, value: cookie.value });
    groups.set(base, group);
  }

  if (groups.size === 0) return null;

  // 一个 storageState 里理论上只有一条会话；多的话取第一条，不猜。
  const [projectRef, group] = groups.entries().next().value as [
    string,
    { parts: { order: number; value: string }[] },
  ];
  const joined = [...group.parts]
    .sort((a, b) => a.order - b.order)
    .map((part) => part.value)
    .join("");

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeValue(joined));
  } catch {
    return null;
  }

  const session = (Array.isArray(parsed) ? parsed[0] : parsed) as RawSession | undefined;
  if (!session || typeof session !== "object") return null;

  const refreshToken = typeof session.refresh_token === "string" ? session.refresh_token : "";
  if (refreshToken === "") return null;

  const expiresAtSeconds = typeof session.expires_at === "number" ? session.expires_at : null;
  const email =
    session.user && typeof session.user === "object" && typeof session.user.email === "string"
      ? session.user.email
      : null;

  return {
    projectRef: projectRef.replace(/^sb-/, ""),
    accessToken: typeof session.access_token === "string" ? session.access_token : null,
    refreshToken,
    // 秒 → 毫秒。有的版本写的是毫秒（10 位 vs 13 位），按位数兜一下。
    expiresAtMs:
      expiresAtSeconds === null
        ? null
        : expiresAtSeconds > 1e12
          ? Math.round(expiresAtSeconds)
          : Math.round(expiresAtSeconds * 1000),
    email,
  };
}

/** 「还剩多少分钟」——给脚本打印用；已过期返回负数。 */
export function minutesLeft(expiresAtMs: number | null, nowMs: number): number | null {
  if (expiresAtMs === null) return null;
  return Math.round((expiresAtMs - nowMs) / 60_000);
}

/**
 * 把刷新回来的 token 写回 cookie 值（`base64-<b64(JSON)>`）。
 *
 * 为什么需要写回：Supabase 的 refresh token **一次一换**——用一次，旧的立刻作废。
 * 自检脚本为了判断「还能不能用」必须真的去换一次，换完如果不写回，
 * 那份 state.json 就当场变成废票，下一次跑只会得到
 * `refresh_token_already_used`，然后被迫再手工登录一次。
 *
 * 只改 token 三件套，其余字段（user、token_type…）原样保留。
 */
export function encodeSessionCookie(payload: Record<string, unknown>): string {
  return `base64-${Buffer.from(JSON.stringify(payload), "utf8").toString("base64")}`;
}

/** 把 storageState 里那条会话 cookie 的原始 JSON 取出来（写回时要改它，不能只拿解出来的字段）。 */
export function readSessionPayload(cookies: readonly CookieLike[]): {
  projectRef: string;
  payload: Record<string, unknown>;
} | null {
  const groups = new Map<string, { order: number; value: string }[]>();

  for (const cookie of cookies) {
    const match = AUTH_COOKIE.exec(cookie.name);
    if (!match) continue;
    const [, base, chunkIndexRaw] = match;
    const order = chunkIndexRaw === undefined ? -1 : Number(chunkIndexRaw);
    const parts = groups.get(base) ?? [];
    parts.push({ order, value: cookie.value });
    groups.set(base, parts);
  }

  if (groups.size === 0) return null;
  const [base, parts] = groups.entries().next().value as [string, { order: number; value: string }[]];
  const joined = [...parts].sort((a, b) => a.order - b.order).map((p) => p.value).join("");

  try {
    const parsed: unknown = JSON.parse(decodeValue(joined));
    const session = (Array.isArray(parsed) ? parsed[0] : parsed) as unknown;
    if (!session || typeof session !== "object") return null;
    return { projectRef: base.replace(/^sb-/, ""), payload: session as Record<string, unknown> };
  } catch {
    return null;
  }
}
