import type { Metadata } from "next";

import { LoginForm } from "@/features/account/LoginForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "登录 · EXERCISE",
  description: "用邮箱一次性链接登录，把本机记录可选地放到云端。",
};

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 py-10 sm:px-8">
      <PageHeader
        index="05.1"
        kicker="Account · Sign in"
        title="登录"
        titleEn="Sign in"
          description="登录不是使用它的前提。登录只是让你换台设备也能接着记——数据留在本机也完全能用。"
      />

      <section className="mt-8">
        <LoginForm />
      </section>

      <section className="mt-10 space-y-4 border-t border-line pt-6 text-[13px] leading-relaxed text-muted">
        <p>
          <span className="text-text">为什么是邮箱链接：</span>
          没有密码要记，也没有密码能被撞库。点一次链接就是一次登录。
        </p>
        <p>
          <span className="text-text">登录后数据放哪：</span>
          只有你自己能读（数据库里每行都绑了你的账号，规则写在
          <code className="mx-1 text-[12px] text-text">docs/14-backend.md</code>
          的 RLS 矩阵里）。登录时系统会问你一次「要不要把本机已有的记录带到云端」——不点确认就不会上传。
        </p>
        <p>
          <span className="text-text">不想登录：</span>
          直接回
          <a href={ROUTES.journal} className="mx-1 text-accent hover:underline">
            日志
          </a>
          继续用，记录只在这台浏览器里。
        </p>
      </section>
    </main>
  );
}
