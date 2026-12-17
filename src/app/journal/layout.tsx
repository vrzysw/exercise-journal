import type { ReactNode } from "react";
import { StorageNotice } from "@/features/journal";

/**
 * 日志模块的路由壳（阶段二 M0-3）。
 *
 * 只做一件事：在每条日志页的最上面挂「存不了数据」的提示（浏览器禁了存储时）——
 * 这是唯一一个会同时影响四五个子页面的横切状态，写在 layout 里才不会漏。
 *
 * 2026-12-17：「网络有点慢」横幅不再展示给用户（产品要求：不向用户暴露网站缺点），
 * 判定逻辑与埋点保留，后续可在诊断页查看。
 */
export default function JournalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <StorageNotice />
      {children}
    </div>
  );
}
