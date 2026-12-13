import type { SupabaseClient } from "@supabase/supabase-js";

import type { JournalAdapter } from "./journal-adapter";
import { localJournalAdapter } from "./local-journal-adapter";
import { createRemoteJournalAdapter } from "./remote-journal-adapter";
import { withTelemetry } from "./telemetry-proxy";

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
let current: JournalAdapter = withTelemetry(localJournalAdapter, "local");
/**
 * 当前是不是云端模式。**不能靠 `current !== localJournalAdapter` 判断**：
 * M5-2 起每个实现外面都套了一层遥测代理，identity 天生就不相等。
 */
let remote = false;

export function getJournalAdapter(): JournalAdapter {
  return current;
}

/** 给离线队列壳（withOfflineQueue）与测试用：不再套遥测，避免同一层包两次 */
export function setJournalAdapter(next: JournalAdapter): void {
  current = next;
}

/** 测试收尾用：换回本地实现，避免用例之间互相污染 */
export function resetJournalAdapter(): void {
  current = withTelemetry(localJournalAdapter, "local");
  remote = false;
}

/**
 * 登录成功后切到云端（M3-3）。
 * 传进来的是 `getBrowserSupabase()` 的实例——这里只收 client，不 import `@/lib/supabase/*`，
 * 这样单测可以塞假的 client，不需要真连一次网络。
 */
export function useRemoteJournal(client: SupabaseClient): void {
  current = withTelemetry(createRemoteJournalAdapter(client), "remote");
  remote = true;
}

/** 退出登录 / 主动切回本机模式 */
export function useLocalJournal(): void {
  current = withTelemetry(localJournalAdapter, "local");
  remote = false;
}

/** 当前是不是云端模式（界面要据此提示「数据在云端」还是「只在这台浏览器」） */
export function isRemoteJournal(): boolean {
  return remote;
}

export { localJournalAdapter, createRemoteJournalAdapter };
export type { JournalAdapter, JournalPageOptions, WorkoutDateEntry, WorkoutVersion } from "./journal-adapter";
