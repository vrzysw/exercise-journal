"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ROUTES } from "@/lib/routes";

import { initJournalMode, signOutJournalMode, useJournalMode } from "./journal-mode-store";
import { OutboxBadge } from "./OutboxBadge";
import { PasswordForm } from "./PasswordForm";

/**
 * 页头右上角的账号位（M3-4）。
 *
 * 三种状态，都要一眼说清「我的数据在哪」：
 * 1. 判定中：什么都不显示（不闪「本机模式」）；
 * 2. 本机模式：一个「登录」入口 + 说明它是可选的；
 * 3. 云端模式：当前邮箱 + 退出。
 *
 * 「待同步 n 条」也挂在这里：断网记的东西优先让人看见，而不是藏在某个子页里。
 *
 * 它也是**模式的启动点**：挂载时调一次 `initJournalMode()`，
 * 判定完成后才把适配器切到云端——不登录就一直是本机模式。
 */
export function AccountMenu() {
  const { ready, mode, email, problem } = useJournalMode();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void initJournalMode();
  }, []);

  if (!ready) return null;

  if (mode === "local") {
    return (
      <div className="flex items-center gap-2">
        <OutboxBadge />
        <Link
          href={ROUTES.login}
          data-account-mode="local"
          title="不登录也能用，数据只存在这台浏览器里；登录后可以同步到云端"
          className="tap whitespace-nowrap border border-line px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
        >
          登录 <span className="text-muted">（可选）</span>
        </Link>
      </div>
    );
  }

  return (
    <div data-account-mode="remote" className="flex items-center gap-2 text-[11px]">
      <OutboxBadge />
      <span className="hidden max-w-[16rem] truncate text-muted md:inline" title={email ?? undefined}>
        {email ?? "已登录"}
      </span>
      {problem && (
        <Link
          href={ROUTES.login}
          data-session-problem
          title={problem}
          className="tap whitespace-nowrap border border-warn/50 px-2 py-1 text-warn transition-colors hover:border-warn hover:text-warn"
        >
          登录已过期
        </Link>
      )}
      <PasswordForm />
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void signOutJournalMode().finally(() => setBusy(false));
        }}
        className="tap border border-line px-2 py-1 text-muted transition-colors hover:border-danger/60 hover:text-danger disabled:opacity-60"
      >
        {busy ? "退出中…" : "退出"}
      </button>
    </div>
  );
}
