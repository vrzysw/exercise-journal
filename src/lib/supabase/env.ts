/**
 * Supabase 的公开配置（只有 URL 与 publishable / anon key）。
 *
 * 三条纪律：
 * 1. **只读 `NEXT_PUBLIC_*`**。`SUPABASE_SERVICE_ROLE_KEY` 永远不许出现在这里——
 *    凡是 `NEXT_PUBLIC_` 前缀的变量都会被打进客户端 JS，等于公开。
 * 2. 缺配置时**不抛异常**，`hasSupabaseEnv` 返回 false，页面显示一句人能看懂的话。
 *    没配好就白屏，是最难查的一类故障。
 * 3. 值来自 `.env.local`（已 gitignore）或部署平台的环境变量。
 */

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

/** 两项都像样才算配好了：URL 必须是 https、key 不能是文件里的占位符。 */
export function hasSupabaseEnv(): boolean {
  if (!SUPABASE_URL.startsWith("https://")) return false;
  if (SUPABASE_ANON_KEY.length < 20) return false;
  if (SUPABASE_ANON_KEY.includes("<") || SUPABASE_ANON_KEY.includes("你的")) return false;
  return true;
}

/** 给界面用的一句话说明（不暴露任何值）。 */
export const SUPABASE_ENV_HINT =
  "还没配置 Supabase：在项目根目录的 .env.local 里填 NEXT_PUBLIC_SUPABASE_URL 与 NEXT_PUBLIC_SUPABASE_ANON_KEY，然后重启 dev。";
