"use client";

import { useEffect, useState } from "react";
import { readStore } from "@/data/storage/journal-storage";
import { deriveJournalStatus, describeJournalStatus, type JournalStatus } from "@/features/journal/status";

/**
 * 首页日志卡片上的一行「今日状态」。
 *
 * 三个刻意的选择：
 * 1. **只读 `readStore()`，不走 `listWorkouts()`** —— 后者会顺手 `ensureSeeded()`，
 *    意味着"打开首页"就等于往本机写 9 条示例记录。首页不该有写副作用。
 * 2. **数字在浏览器里现算**：首页是静态页面（`○`），本地存储只有客户端才看得见；
 *    这里用 `useEffect` 补上，SSR 先给一句中性文案，不假造数字。
 * 3. **日期用本地日历日**：`toLocaleDateString` 的处理会被时区带偏，所以手动拼 `YYYY-MM-DD`。
 */
function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function JournalStatusLine() {
  const [status, setStatus] = useState<JournalStatus | null>(null);

  useEffect(() => {
    const store = readStore();
    setStatus(deriveJournalStatus(Object.values(store.workouts), localToday()));
  }, []);

  const text = status === null ? "正在读本机记录…" : describeJournalStatus(status);

  return (
    <p
      data-journal-status={status === null ? "loading" : "ready"}
      className="mt-2 font-mono text-[11px] text-accent/80"
    >
      {text}
    </p>
  );
}
