import type { JournalAdapter } from "./journal-adapter";
import { localJournalAdapter } from "./local-journal-adapter";

/**
 * 适配器工厂：整个应用**只在这里**决定日志数据存在哪。
 *
 * M3-1 之前页面直接 import `@/data/repositories` 里的函数；
 * 现在那边是一层薄壳，最终都落到这里。将来接 Supabase 只改这个文件（加一行 `remoteAdapter`），
 * 页面、组件、测试一行都不用动 —— 这就是「换后端只改一层」的兑现方式。
 *
 * `setJournalAdapter` 只给测试与将来的「登录后切远端」用：
 * 它不是给页面调用的，页面永远只拿 `getJournalAdapter()` 的当前实现。
 */
let current: JournalAdapter = localJournalAdapter;

export function getJournalAdapter(): JournalAdapter {
  return current;
}

export function setJournalAdapter(next: JournalAdapter): void {
  current = next;
}

/** 测试收尾用：换回本地实现，避免用例之间互相污染 */
export function resetJournalAdapter(): void {
  current = localJournalAdapter;
}

export { localJournalAdapter };
export type { JournalAdapter };
