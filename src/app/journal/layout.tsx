import type { ReactNode } from "react";
import { StorageNotice } from "@/features/journal";

/**
 * 日志模块的路由壳（阶段二 M0-3）。
 *
 * 只做一件事：在每条日志页的最上面挂「存不了数据」的提示——
 * 这是唯一一个会同时影响四五个子页面的横切状态，写在 layout 里才不会漏。
 */
export default function JournalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <StorageNotice />
      {children}
    </div>
  );
}
