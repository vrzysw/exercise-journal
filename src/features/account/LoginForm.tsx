"use client";

import { useState } from "react";
import Link from "next/link";

import { SUPABASE_ENV_HINT, hasSupabaseEnv } from "@/lib/supabase/env";
import { ROUTES } from "@/lib/routes";

/**
 * 邮箱魔法链接登录。
 *
 * 刻意不做的事：
 * - 不存密码（没有密码就没有"忘记密码"和"弱密码"两件事）；
 * - 不发确认码（Supabase 发的就是一次性的登录链接）；
 * - 不在客户端判断"邮箱格式错"以外的任何事——真正的校验在服务端。
 */
export function LoginForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = hasSupabaseEnv();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmed = email.trim();
    if (!trimmed.includes("@")) {
      setError("邮箱看起来不对——至少要有 @ 和后面的域名。");
      return;
    }

    setBusy(true);
    // 只点「发链接」时才把这包（约 70 kB）拉下来：登录页本身不必为它变重。
    const { getBrowserSupabase } = await import("@/lib/supabase/client");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setBusy(false);
      setError(SUPABASE_ENV_HINT);
      return;
    }
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: trimmed,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(ROUTES.journal)}` },
    });
    setBusy(false);

    if (sendError) {
      setError(`邮件没发出去：${sendError.message}`);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="border border-accent/40 bg-accent/[0.06] p-5" data-login-sent>
        <p className="text-[15px] text-text">邮件已发出，去收件箱点那个链接。</p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          发给 <span className="text-text">{email.trim()}</span>。链接一次性、几十分钟内有效。
          没收到就看一眼垃圾箱——内置邮件服务经常被判进那里。
        </p>
        <button
          type="button"
          onClick={() => setSent(false)}
          className="mt-4 border border-line px-3 py-1.5 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
        >
          换一个邮箱
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="border border-line bg-surface p-5" data-login-form>
      <label htmlFor="login-email" className="block font-mono text-[11px] uppercase tracking-wider text-muted">
        Email · 邮箱
      </label>
      <input
        id="login-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="you@example.com"
        className="mt-2 w-full border border-line bg-bg px-3 py-2 text-[15px] text-text outline-none focus:border-accent/70"
        disabled={busy || !configured}
      />

      <p className="mt-2 text-[12px] leading-relaxed text-muted">
        不发密码：填邮箱，我给你一个一次性登录链接。登录后本机记录可以选择搬到云端。
      </p>

      {!configured && (
        <p className="mt-3 border-l-2 border-warn/60 pl-3 text-[12px] leading-relaxed text-warn" data-login-unconfigured>
          {SUPABASE_ENV_HINT}
        </p>
      )}

      {error && (
        <p className="mt-3 border-l-2 border-danger/60 pl-3 text-[12px] leading-relaxed text-danger" data-login-error>
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy || !configured}
          className="bg-accent px-4 py-2 text-[13px] font-medium text-[rgb(var(--accent-ink))] transition-opacity disabled:opacity-50"
        >
          {busy ? "发送中…" : "发登录链接"}
        </button>
        <Link href={ROUTES.home} className="text-[12px] text-muted hover:text-accent">
          继续用本机模式（数据只在这台浏览器）
        </Link>
      </div>
    </form>
  );
}
