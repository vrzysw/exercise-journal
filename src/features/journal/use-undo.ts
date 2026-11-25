"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * 删除后的"后悔窗口"。
 *
 * 为什么是 10 秒：短到不会让"删除"变味（它不是软删除，时间一过就真没了），
 * 又长到够手滑的人反应过来点一下撤销。窗口只活在这一个页面的内存里——
 * 刷新页面就没了，这是刻意的：撤销不是"回收站"，别让人以为删掉的东西一直存着。
 *
 * 这个 hook 只管倒计时与显示，快照由调用方自己拿着：
 * 因为撤销要写回的是"整条记录"，而不是 hook 该操心的事。
 */
export const UNDO_WINDOW_MS = 10_000;

interface Pending {
  label: string;
  deadline: number;
}

export function useUndoWindow() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [pending]);

  const secondsLeft = pending ? Math.max(0, Math.ceil((pending.deadline - now) / 1000)) : 0;
  const expired = pending !== null && secondsLeft <= 0;

  useEffect(() => {
    if (expired) setPending(null);
  }, [expired]);

  const start = useCallback((label: string) => {
    setNow(Date.now());
    setPending({ label, deadline: Date.now() + UNDO_WINDOW_MS });
  }, []);

  const clear = useCallback(() => setPending(null), []);

  return { pending, secondsLeft, start, clear };
}
