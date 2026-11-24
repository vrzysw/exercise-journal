import Link from "next/link";
import { ROUTES } from "@/lib/routes";

export default function NotFound() {
  return (
    <div className="flex min-h-[52vh] flex-col justify-center gap-6">
      <p className="font-mono text-label uppercase text-accent">404 · Not found</p>
      <h1 className="text-display font-black">这页还没长出来。</h1>
      <p className="max-w-md text-[14px] leading-relaxed text-muted">
        路径不存在，或者对应的模块还没到填充步骤。回首页从四个入口进。
      </p>
      <Link
        href={ROUTES.home}
        className="w-fit border border-line px-4 py-2.5 text-[13px] transition-colors duration-150 hover:border-accent hover:text-accent"
      >
        返回首页 →
      </Link>
    </div>
  );
}
