"use client";

import { useState } from "react";

import { describePasswordError, validatePasswordPair } from "./login-messages";

/**
 * 设置/修改密码（M7-2）。
 *
 * 为什么值得有：验证码登录每次都要一封邮件——日常每天打开 App 不该烧邮件配额，
 * 也不该逼人切到邮箱。设一次密码之后，「打开 → 输密码 → 进」只要两步。
 *
 * 三条纪律：
 * - 密码只进 `updateUser()`，不进任何日志/遥测/URL；
 * - 本地先校验「≥8 位 + 两次一致」，不合格不发请求；
 * - 「忘记密码」不新增重置邮件：用验证码登录一次，再回到这里重设。
 */
export function PasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setDone(null);

    const problem = validatePasswordPair(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    const { getBrowserSupabase } = await import("@/lib/supabase/client");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setBusy(false);
      setError("Supabase 环境变量没配好，密码存不到云端。");
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (updateError) {
      setError(describePasswordError(updateError.message, updateError.status));
      return;
    }

    setPassword("");
    setConfirm("");
    setDone("密码已设置。下次登录可以直接输密码，不用再等邮件。");
  }

  return (
    <details className="relative" data-password-panel>
      <summary className="tap cursor-pointer border border-line px-2 py-1 text-muted transition-colors hover:border-accent/60 hover:text-accent">
        密码
      </summary>
      <form
        onSubmit={handleSubmit}
        className="absolute right-0 z-20 mt-2 w-[min(20rem,80vw)] border border-line bg-surface p-4 shadow-lg"
        data-password-form
      >
        <p className="text-[12px] leading-relaxed text-muted">
          设一个密码，以后登录不用每次等邮件。忘了就用验证码登录一次，再回来重设。
        </p>

        <label htmlFor="account-password" className="mt-3 block font-mono text-[11px] uppercase tracking-wider text-muted">
          Password · 至少 8 位
        </label>
        <input
          id="account-password"
          data-password
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={busy}
          className="mt-1 w-full border border-line bg-bg px-3 py-2 text-[14px] text-text outline-none focus:border-accent/70"
        />

        <label htmlFor="account-password-confirm" className="mt-3 block font-mono text-[11px] uppercase tracking-wider text-muted">
          Confirm · 再输一遍
        </label>
        <input
          id="account-password-confirm"
          data-password-confirm
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          disabled={busy}
          className="mt-1 w-full border border-line bg-bg px-3 py-2 text-[14px] text-text outline-none focus:border-accent/70"
        />

        {error && (
          <p className="mt-3 border-l-2 border-danger/60 pl-3 text-[12px] leading-relaxed text-danger" data-password-error>
            {error}
          </p>
        )}
        {done && (
          <p className="mt-3 border-l-2 border-accent/60 pl-3 text-[12px] leading-relaxed text-accent" data-password-done>
            {done}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-3 bg-accent px-3 py-1.5 text-[12px] font-medium text-[rgb(var(--accent-ink))] disabled:opacity-50"
        >
          {busy ? "保存中…" : "保存密码"}
        </button>
      </form>
    </details>
  );
}
