/**
 * 云端 e2e 的跑前自检：`tests/e2e/.auth/state.json` 里那份登录态还能不能用？
 *
 * 背景（2026-12-01）：云端用例要真会话才能跑，而登录态是「某一次登录」的快照。
 * access token 一小时就过期——过期后用例会红得莫名其妙，看着像功能坏了。
 * 这个脚本在 Playwright 启动之前先跑一次，把「该重新登录」和「功能真坏了」分开。
 *
 * 三分支：
 *   · 没设置 CLOUD_E2E_BASE / 没有 state.json → 云端用例本来就会被 skip，直接放行；
 *   · refresh 成功 → 打印谁登录的、还剩多久，放行；
 *   · refresh 被拒 → 明确说「该重跑了」并退出 1（不让用例红得莫名）；
 *   · 纯网络不通 → 只警告，不拦（沙箱/地铁里不该假装登录态坏了）。
 *
 * 用 `node --experimental-strip-types` 直接跑 TS（本机 Node v26.13.1 实测可用）。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { existsSync } from "node:fs";
import {
  encodeSessionCookie,
  minutesLeft,
  parseSessionCookie,
  readSessionPayload,
  type CookieLike,
} from "../src/lib/session-cookie.ts";

const STATE_PATH = process.env.CLOUD_E2E_STATE ?? "tests/e2e/.auth/state.json";
const BASE = process.env.CLOUD_E2E_BASE ?? "";

/** 剩余多少分钟就不主动刷新（M7-5）：够跑完一轮 e2e 即可，别把 refresh token 当消耗品。 */
const SKIP_REFRESH_MINUTES = 10;

interface StorageState {
  cookies?: CookieLike[];
}

/** 只认会话 cookie，别把 `…-auth-token-code-verifier` 也当会话（登录流程的红鲱鱼）。 */
const AUTH_COOKIE_NAME = /^sb-.+-auth-token(?:\.\d+)?$/;

function note(message: string): void {
  console.log(message);
}

function readState(path: string): StorageState | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as StorageState;
  } catch {
    return null;
  }
}

/** Supabase 的地址与公开 key：先看 .env.local，再退回 next.config.mjs 里内联的那两个值。 */
function loadSupabase(): { url: string; key: string } | null {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  let key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

  if ((url === "" || key === "") && existsSync(".env.local")) {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (!match) continue;
      const [, name, raw] = match;
      const value = raw.replace(/^["']|["']$/g, "");
      if (name === "NEXT_PUBLIC_SUPABASE_URL" && url === "") url = value;
      if (name === "NEXT_PUBLIC_SUPABASE_ANON_KEY" && key === "") key = value;
    }
  }

  if ((url === "" || key === "") && existsSync("next.config.mjs")) {
    const text = readFileSync("next.config.mjs", "utf8");
    url ||= /NEXT_PUBLIC_SUPABASE_URL:\s*"([^"]+)"/.exec(text)?.[1] ?? "";
    key ||= /NEXT_PUBLIC_SUPABASE_ANON_KEY:\s*"([^"]+)"/.exec(text)?.[1] ?? "";
  }

  if (url === "" || key === "") return null;
  return { url: url.replace(/\/$/, ""), key };
}

/**
 * 把刷新得到的新 token 写回 state.json 里那条会话 cookie。
 * 返回 false 表示结构认不出来（不抛，让调用方决定怎么说）。
 */
function writeBack(
  state: StorageState,
  fresh: { access_token?: string; refresh_token?: string; expires_at?: number; expires_in?: number; token_type?: string },
): boolean {
  const cookies = state.cookies ?? [];
  const found = readSessionPayload(cookies);
  if (!found || typeof fresh.access_token !== "string" || typeof fresh.refresh_token !== "string") {
    return false;
  }

  const payload = {
    ...found.payload,
    access_token: fresh.access_token,
    refresh_token: fresh.refresh_token,
    expires_at: fresh.expires_at ?? found.payload.expires_at,
    expires_in: fresh.expires_in ?? found.payload.expires_in,
    token_type: fresh.token_type ?? found.payload.token_type,
  };
  const value = encodeSessionCookie(payload);

  const next = {
    ...state,
    cookies: cookies.map((cookie) =>
      AUTH_COOKIE_NAME.test(cookie.name) ? { ...cookie, value } : cookie,
    ),
  };

  try {
    writeFileSync(STATE_PATH, JSON.stringify(next, null, 2), "utf8");
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<number> {
  if (BASE === "") {
    note("· 没设置 CLOUD_E2E_BASE —— 云端用例会被跳过，不用自检。");
    return 0;
  }

  const state = readState(STATE_PATH);
  if (!state) {
    note(`· 没有 ${STATE_PATH} —— 云端用例会被跳过。要真跑一次：npm run auth:state`);
    return 0;
  }

  const session = parseSessionCookie(state.cookies ?? []);
  if (!session) {
    console.error(`✗ ${STATE_PATH} 里读不出会话。重新存一次：npm run auth:state`);
    return 1;
  }

  const left = minutesLeft(session.expiresAtMs, Date.now());
  const who = session.email ?? "（不知道谁）";
  note(`· 登录态快照：${who}，access token ${left === null ? "到期时间未知" : left >= 0 ? `还剩 ${left} 分钟` : `已过期 ${-left} 分钟`}`);

  /*
   * M7-5：还剩 >10 分钟就别刷。
   *
   * 每次 refresh 都会把 refresh token 换掉，而换到的那个必须写回文件；
   * 本地连跑几轮时，本来够用的 token 被主动刷没，反而多一次失败机会。
   * 10 分钟是「跑完一轮 e2e + 余量」的经验值。
   */
  if (left !== null && left > SKIP_REFRESH_MINUTES) {
    note(`✓ 还剩 ${left} 分钟，够跑一轮，跳过刷新（refresh token 一次一换，不浪费它）——可以跑云端用例。`);
    return 0;
  }

  const supabase = loadSupabase();
  if (!supabase) {
    console.error("✗ 找不到 Supabase 地址 / 公开 key（.env.local 与 next.config.mjs 都没有）。");
    return 1;
  }

  let response: Response;
  try {
    response = await fetch(`${supabase.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: supabase.key },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    });
  } catch {
    note("⚠️ 连不上 Supabase —— 自检跳过（用例可能因此红，先看网络/代理）。");
    return 0;
  }

  if (response.ok) {
    const body = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_at?: number;
      expires_in?: number;
      token_type?: string;
    };
    const fresh = typeof body.expires_at === "number" ? body.expires_at * 1000 : null;
    const freshLeft = minutesLeft(fresh, Date.now());

    // ⚠️ 关键一步：Supabase 的 refresh token 一次一换，换完必须写回，
    // 否则这份 state.json 当场变成废票（下次只会得到 refresh_token_already_used）。
    const written = writeBack(state, body);
    note(`✓ 会话可用（已换到新 token${freshLeft === null ? "" : `，可用 ${freshLeft} 分钟`}）——可以跑云端用例。`);
    note(
      written
        ? `  · 新 token 已写回 ${STATE_PATH}（refresh token 是一次一换的，不写回就等于把这份登录态用废了）`
        : "  · 写回失败（state.json 结构认不出来），下次可能需要重新登录",
    );
    return 0;
  }

  const detail = await response.text();
  console.error(`✗ 会话已失效（HTTP ${response.status}）。`);
  console.error(`  ${detail.slice(0, 200).replace(/\s+/g, " ")}`);
  console.error("  修法：npm run auth:state（会弹出 Edge，登录一次即可）。");
  return 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error("✗ 自检脚本自己崩了：", error);
    process.exit(1);
  },
);
