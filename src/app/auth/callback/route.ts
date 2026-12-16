import { NextResponse, type NextRequest } from "next/server";

import { getServerSupabase } from "@/lib/supabase/server";

/**
 * 魔法链接的落点：Supabase 把用户从这里带回站点，带上 `code`。
 *
 * 流程：换会话（写 cookie）→ 跳回去。失败就回 /login 并带一句原因，
 * 不把用户扔在一个 500 页面上。
 *
 * 只接受站内 `next`（以 `/` 开头且不是 `//`），否则可能被拿去当开放跳转。
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const rawNext = url.searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
  }

  const supabase = await getServerSupabase();
  if (!supabase) {
    return NextResponse.redirect(new URL("/login?error=not_configured", url.origin));
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const reason = encodeURIComponent(error.message);
    return NextResponse.redirect(new URL(`/login?error=${reason}`, url.origin));
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
