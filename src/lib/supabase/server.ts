import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_ANON_KEY, SUPABASE_URL, hasSupabaseEnv } from "./env";

/**
 * 服务端（Server Component / Route Handler）用的 Supabase 客户端。
 *
 * 会话放在 cookie 里，所以服务端也能知道「谁登录了」——
 * 这正是选 `@supabase/ssr` 而不是把 token 塞 localStorage 的原因：
 * 服务端渲染就能直接拿到已登录状态，不会先闪一下「未登录」。
 *
 * 注意：Server Component 里 cookie 是只读的。`setAll` 在这里可能抛错，
 * 官方建议是「捕获并忽略」——真正的会话刷新发生在 middleware 或 Route Handler 里。
 */
export async function getServerSupabase(): Promise<SupabaseClient | null> {
  if (!hasSupabaseEnv()) return null;

  const store = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(list) {
        try {
          for (const { name, value, options } of list) {
            store.set(name, value, options);
          }
        } catch {
          // Server Component 里不能写 cookie：留给 middleware / route handler 处理。
        }
      },
    },
  });
}

/** 当前登录用户（没登录返回 null）。 */
export async function getServerUser() {
  const supabase = await getServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
}
