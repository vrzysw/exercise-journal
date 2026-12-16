"use client";

import { useState } from "react";
import Link from "next/link";

import { SUPABASE_ENV_HINT, hasSupabaseEnv } from "@/lib/supabase/env";
import { ROUTES } from "@/lib/routes";
import { trackLogin } from "@/lib/analytics";

import { refreshJournalMode } from "./journal-mode-store";
import {
  describePasswordError,
  describeVerifyError,
  isCodeComplete,
  MIN_PASSWORD_LENGTH,
  normalizeCode,
} from "./login-messages";

/**
 * 邮箱登录（M7-1 起改验证码优先）。
 *
 * 为什么从「魔法链接」改成「6 位验证码优先」：
 * 点链接要**切到邮箱 App → 找到邮件 → 点开 → 跳回浏览器**，手机上这四步里
 * 任何一步都可能把人丢掉（尤其是 PWA 独立窗口，链接会在浏览器里打开）。
 * 验证码只要看一眼、回来敲六位；链接仍然保留——两者是同一封邮件里的两条路。
 *
 * 刻意不做的事：
 * - 不存密码（没有密码就没有"忘记密码"和"弱密码"两件事）；
 * - 不在客户端判断"邮箱格式错"以外的任何事——真正的校验在服务端；
 * - 不在客户端猜验证码有效期：过期文案由服务端说了算。
 */
export function LoginForm() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [withPassword, setWithPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const configured = hasSupabaseEnv();
  const trimmed = email.trim();

  function validateEmail(): boolean {
    if (trimmed.includes("@")) return true;
    setError("邮箱看起来不对——至少要有 @ 和后面的域名。");
    return false;
  }

  /** 发验证码（首次与「重新发一封」共用）。 */
  async function sendCode(): Promise<void> {
    setError(null);
    setBusy(true);
    // 只点发送时才把这包（约 70 kB）拉下来：登录页本身不必为它变重。
    const { getBrowserSupabase } = await import("@/lib/supabase/client");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setBusy(false);
      setError(SUPABASE_ENV_HINT);
      return;
    }
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: trimmed,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(ROUTES.journal)}`,
      },
    });
    setBusy(false);

    if (sendError) {
      setError(`邮件没发出去：${sendError.message}`);
      return;
    }
    setSent(true);
  }

  async function handleSend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateEmail()) return;
    setNotice(null);
    await sendCode();
  }

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!isCodeComplete(code)) {
      setError("验证码至少 6 位数字（邮件里有几位就填几位）。");
      return;
    }

    setBusy(true);
    const { getBrowserSupabase } = await import("@/lib/supabase/client");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setBusy(false);
      setError(SUPABASE_ENV_HINT);
      return;
    }

    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: trimmed,
      token: normalizeCode(code),
      type: "email",
    });

    if (verifyError) {
      setBusy(false);
      setError(describeVerifyError(verifyError.message, verifyError.status));
      setCode("");
      return;
    }

    // 会话刚建立：把适配器从本机切到云端，再整页进日志。
    // 用整页跳转而不是 router.replace：登录后所有页面都该按新身份重新取数，
    // 客户端路由会留下上一份「本机模式」的缓存树。
    trackLogin();
    await refreshJournalMode();
    window.location.assign(ROUTES.journal);
  }

  async function handleResend() {
    setNotice(null);
    setError(null);
    await sendCode();
    setNotice("又发了一封。以最新那封为准，旧的验证码已经作废。");
  }

  /** M7-2：有密码的人直接输密码，不必为一封邮件切到邮箱 App。 */
  async function handlePasswordSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!validateEmail()) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`密码至少 ${MIN_PASSWORD_LENGTH} 位。`);
      return;
    }

    setBusy(true);
    const { getBrowserSupabase } = await import("@/lib/supabase/client");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setBusy(false);
      setError(SUPABASE_ENV_HINT);
      return;
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: trimmed,
      password,
    });
    setBusy(false);

    if (signInError) {
      setError(describePasswordError(signInError.message, signInError.status));
      return;
    }

    trackLogin();
    await refreshJournalMode();
    window.location.assign(ROUTES.journal);
  }

  if (withPassword) {
    return (
      <form
        onSubmit={handlePasswordSignIn}
        className="border border-line bg-surface p-5"
        data-login-password-form
      >
        <label htmlFor="login-email-password" className="block font-mono text-[11px] uppercase tracking-wider text-muted">
          Email · 邮箱
        </label>
        <input
          id="login-email-password"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          disabled={busy || !configured}
          className="mt-2 w-full border border-line bg-bg px-3 py-2 text-[15px] text-text outline-none focus:border-accent/70"
        />

        <label htmlFor="login-password" className="mt-3 block font-mono text-[11px] uppercase tracking-wider text-muted">
          Password · 密码
        </label>
        <input
          id="login-password"
          data-login-password
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={busy || !configured}
          className="mt-2 w-full border border-line bg-bg px-3 py-2 text-[15px] text-text outline-none focus:border-accent/70"
        />

        <p className="mt-2 text-[12px] leading-relaxed text-muted">
          忘了密码？先用验证码登录一次，再到右上角账号菜单里重设——不额外发重置邮件。
        </p>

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
            {busy ? "登录中…" : "用密码登录"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setWithPassword(false);
              setError(null);
            }}
            className="border border-line px-3 py-2 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50"
          >
            改用验证码
          </button>
          <Link href={ROUTES.home} className="text-[12px] text-muted hover:text-accent">
            继续用本机模式
          </Link>
        </div>
      </form>
    );
  }

  if (sent) {
    return (
      <div className="border border-accent/40 bg-accent/[0.06] p-5" data-login-sent>
        <p className="text-[15px] text-text">邮件已发出：里面有 6 位验证码，也有登录链接。</p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          发给 <span className="text-text">{trimmed}</span>。验证码就用下面这格敲进去；
          更想点链接也可以，链接一次性、几十分钟内有效。没收到就看一眼垃圾箱——
          内置邮件服务经常被判进那里。
        </p>

        <form onSubmit={handleVerify} className="mt-4" data-login-code-form>
          <label
            htmlFor="login-code"
            className="block font-mono text-[11px] uppercase tracking-wider text-muted"
          >
            Code · 6 位验证码
          </label>
          <input
            id="login-code"
            data-login-code
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={code}
            onChange={(event) => setCode(normalizeCode(event.target.value))}
            placeholder="邮件里的验证码"
            maxLength={10}
            disabled={busy}
            className="mt-2 w-full border border-line bg-bg px-3 py-2 font-mono text-[18px] tracking-[0.35em] text-text outline-none focus:border-accent/70"
          />

          {error && (
            <p
              className="mt-3 border-l-2 border-danger/60 pl-3 text-[12px] leading-relaxed text-danger"
              data-login-error
              data-login-verify-error
            >
              {error}
            </p>
          )}

          {notice && (
            <p className="mt-3 border-l-2 border-accent/60 pl-3 text-[12px] leading-relaxed text-accent" data-login-notice>
              {notice}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || !configured}
              className="bg-accent px-4 py-2 text-[13px] font-medium text-[rgb(var(--accent-ink))] transition-opacity disabled:opacity-50"
            >
              {busy ? "验证中…" : "验证并登录"}
            </button>
            <button
              type="button"
              disabled={busy || !configured}
              onClick={() => void handleResend()}
              className="border border-line px-3 py-2 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50"
            >
              重新发一封
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setCode("");
                setError(null);
                setNotice(null);
              }}
              className="text-[12px] text-muted hover:text-accent disabled:opacity-50"
            >
              换一个邮箱
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <form onSubmit={handleSend} className="border border-line bg-surface p-5" data-login-form>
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
        不发密码：填邮箱，邮件里给你 6 位验证码（也可以直接点链接）。登录后本机记录可以选择搬到云端。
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
          {busy ? "发送中…" : "发验证码"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setWithPassword(true);
            setError(null);
          }}
          className="border border-line px-3 py-2 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50"
        >
          改用密码登录
        </button>
        <Link href={ROUTES.home} className="text-[12px] text-muted hover:text-accent">
          继续用本机模式（数据只在这台浏览器）
        </Link>
      </div>
    </form>
  );
}
