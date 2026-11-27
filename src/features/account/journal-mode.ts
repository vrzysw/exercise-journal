import { isRemoteJournal } from "@/data/adapters";

/** 「日志数据存在哪」的两种模式（M3-4） */
export type JournalMode = "local" | "remote";

/**
 * 一句话说明当前数据在哪。界面（账号位、数据页）直接用它，避免各处自己拼。
 *
 * 注意：单测不能 import `.tsx`（vitest 用 oxc，jsx 配置不生效），
 * 所以纯函数放在这个 `.ts` 文件里，组件那边再 re-export。
 */
export function describeJournalMode(mode: JournalMode, email: string | null): string {
  if (mode === "remote") return email ? `云端模式 · ${email}` : "云端模式";
  return isRemoteJournal() ? "云端模式" : "本机模式";
}
