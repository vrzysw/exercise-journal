/**
 * Sentry Loader Script 的接入点（M5-6）。
 *
 * 为什么不用 `@sentry/nextjs`：它会把 SDK 织进首屏 bundle，而共享预算只剩
 * 约 11 kB（103 / 115 kB）。Loader Script 是一段外链，只负责先接住早期错误、
 * 再按需拉完整 SDK —— 对首屏 JS 体积零增（真实增长在网络上，由 check:budget
 * 的外链清单记账）。
 *
 * 没配 `NEXT_PUBLIC_SENTRY_LOADER_URL` 时**一个字节都不注入**：开发、CI、e2e
 * 都不该因为第三方没配而多一次请求。配上之后由根布局在 `<head>` 里注入。
 */

export const SENTRY_LOADER_ENV = "NEXT_PUBLIC_SENTRY_LOADER_URL";

type EnvLike = Record<string, string | undefined>;

/** 只接受 https 的 Loader URL；配错就当没配（不让 http/相对路径混进线上）。 */
export function sentryLoaderUrl(env: EnvLike = process.env): string | null {
  const raw = env[SENTRY_LOADER_ENV]?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * `window.sentryOnLoad`：Loader 拉完 SDK 后会调它。
 *
 * 脱敏是硬要求（docs/27 §4）：
 *  - 删 `event.user`（可能带邮箱）与 `request.cookies`（Supabase 会话）；
 *  - URL 去掉 query（`?code=` 是登录一次性码）；
 *  - 序列化后再兜底扫一遍 `sb-…` / `access_token` / `refresh_token`：
 *    命中就把整条事件丢掉 —— 宁可少一条事件，不能把会话发出去。
 *
 * `tracesSampleRate: 0`：性能数字由自有探针量（诊断页），不让 Sentry 再收一份。
 */
export function sentryInitSnippet(): string {
  return [
    "window.sentryOnLoad=function(){try{",
    "Sentry.init({",
    "tracesSampleRate:0,",
    "sendDefaultPii:false,",
    "beforeSend:function(e){",
    "try{",
    "if(!e)return e;",
    "if(e.user)delete e.user;",
    "if(e.request){delete e.request.cookies;",
    "if(typeof e.request.url==='string')e.request.url=e.request.url.split('?')[0];}",
    "var s='';try{s=JSON.stringify(e);}catch(_){}",
    "if(/(sb-[A-Za-z0-9_-]{8,})|(access_token)|(refresh_token)/.test(s))return null;",
    "return e;",
    "}catch(_){return e;}",
    "}",
    "});",
    "}catch(_){}};",
  ].join("");
}
