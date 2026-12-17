import Link from "next/link";
import { BuildId } from "./BuildId";
import { InstallAppButton } from "./InstallAppButton";
import { ROUTES } from "@/lib/routes";

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex w-full max-w-page flex-col gap-3 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10 2xl:px-12">
        <p className="max-w-2xl text-[12px] leading-relaxed text-muted">
          <span className="mr-2 border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink">
            非医疗建议
          </span>
          本应用内容仅用于健身知识学习与训练参考，不构成医疗诊断、治疗或营养处方。
          开始新的训练或饮食方案前，请咨询医生或注册营养师。
        </p>
        <div className="flex flex-wrap items-center gap-4 text-[12px] text-muted">
          <Link href={ROUTES.about} className="tap hover:text-ink">
            关于
          </Link>
          <Link href={ROUTES.promo} className="tap hover:text-ink">
            宣传介绍
          </Link>
          <Link href={ROUTES.privacy} className="tap hover:text-ink">
            隐私
          </Link>
          <Link href={ROUTES.terms} className="tap hover:text-ink">
            条款
          </Link>
          <Link href={ROUTES.disclaimer} className="tap hover:text-ink">
            免责声明
          </Link>
          {/* 只在浏览器允许安装时出现（docs/17 #21） */}
          <InstallAppButton />
          {/* 构建号：线上报了什么错、看到的是哪一版，用它对齐（见 components/shell/BuildId.tsx） */}
          <BuildId />
        </div>
      </div>
    </footer>
  );
}
