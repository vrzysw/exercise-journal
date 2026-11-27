import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_ANON_KEY, SUPABASE_URL, hasSupabaseEnv } from "./env";

/**
 * 浏览器端的 Supabase 客户端。
 *
 * - 惰性创建并复用：`createBrowserClient` 每次调用都会建新实例，
 *   而每次都建会让「登录状态刷新」「事件订阅」重复挂载。
 * - 没配好环境变量时返回 null，调用方负责显示提示，而不是让页面崩。
 */
let cached: SupabaseClient | null = null;

export function getBrowserSupabase(): SupabaseClient | null {
  if (!hasSupabaseEnv()) return null;
  if (cached) return cached;
  cached = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return cached;
}
