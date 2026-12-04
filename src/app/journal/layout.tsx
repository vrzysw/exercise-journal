import type { ReactNode } from "react";
import { NetworkNotice } from "@/features/account";
import { StorageNotice } from "@/features/journal";

/**
 * 日志模块的路由壳（阶段二 M0-3）。
 *
 * 只做一件事：在每条日志页的最上面挂「存不了数据」的提示——
 * 这是唯一一个会同时影响四五个子页面的横切状态，写在 layout 里才不会漏。
 *
 * M5-5 又加了「网络有点慢」：判据同样横切（任何一条读/写都可能慢），
 * 但只在真的连续慢时才出现，位置在文档流最上方，不遮挡任何表单。
 */
export default function JournalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <StorageNotice />
      <NetworkNotice />
      {children}
    </div>
  );
}
