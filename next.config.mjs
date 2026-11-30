/** @type {import('next').NextConfig} */
import { execSync } from "node:child_process";

/**
 * 构建号：让「线上到底跑的是哪一版」变成一眼能看见的事。
 *
 * 2026-11-29 踩过：本地已修、线上产物也已更新，但用户浏览器还拿着旧 chunk，
 * 报错停留在旧文案上，双方都对、却互相说服不了。页脚显示 commit 短哈希之后，
 * 「你看到的是哪一版」可以用一句话确认，不用靠猜。
 *
 * Vercel 上优先用它的环境变量（不依赖仓库里有没有 .git）。
 */
const BUILD_ID = (() => {
  const fromVercel = process.env.VERCEL_GIT_COMMIT_SHA;
  if (fromVercel) return fromVercel.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
})();

const nextConfig = {
  reactStrictMode: true,

  /**
   * 构建产物的目录可以改（默认 `.next`）。
   *
   * 为什么需要：Playwright 的 webServer 会跑 `npm run build`，而 `next build`
   * 默认把产物写进 `.next`——如果这时开发者手里还开着 `npm run dev`，dev 的
   * chunk 会被当场覆盖，服务器报 `Cannot find module './897.js'`、部分路由 500。
   * 2026-11-30 因为这个坑连挂三次（真会话 e2e 全红，看着像代码坏了）。
   * e2e 现在传 `NEXT_DIST_DIR=.next-e2e`，两边各写各的目录，互不影响。
   */
  distDir: process.env.NEXT_DIST_DIR || ".next",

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
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
  },
};

export default nextConfig;
