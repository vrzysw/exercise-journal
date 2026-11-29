/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  /**
   * 为什么这两个值直接写在这里？
   *
   * 它们本来就是「公开值」：
   *   - URL 是站点地址，谁访问都能看到；
   *   - `sb_publishable_…` 是设计上要发给浏览器的钥匙，能读什么由数据库 RLS 兜底
   *     （双账号自检见 docs/14-backend.md §9）。
   *   部署后的 JS 包里本来就有这两个字面量，写在仓库里不构成任何新暴露。
   *
   * 为什么不用 Vercel 的环境变量页？
   *   2026-11-29 实测：`NEXT_PUBLIC_SUPABASE_URL` 能被打进客户端包，
   *   但 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 一直留在 `env.NEXT_PUBLIC_SUPABASE_ANON_KEY`
   *   的运行时查表写法里（没有内联），线上因此一直停在「本机模式」。
   *   `next.config.mjs` 的 `env` 字段是确定性的：构建时注入并内联，不依赖控制台类型（Secret/Config）。
   *
   * 以后换 key 怎么办？
   *   改这里的两个字符串 → 提交 → 自动重新部署。
   *
   * ⚠️ 只放 publishable 级别。`sb_secret_…` / service_role 永远不进这个文件。
   */
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "https://tjjlisbiqlfgiaxchsqn.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_YHNbVpJHUm0x2oi8TI1XEw_VFsa69OT",
  },
};

export default nextConfig;
