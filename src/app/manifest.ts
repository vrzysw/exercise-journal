import type { MetadataRoute } from "next";

/**
 * PWA 清单（M4-1）。
 *
 * 三个数值刻意写死，因为它们在别处有对应物，改一处必须改另一处：
 * - `background_color` / `theme_color` = `globals.css` 里的 `--bg`（11 11 12 → #0B0B0C）；
 * - `icons` 指向 `public/icons/`，由 `npm run icons` 从 `src/app/icon.svg` 现导（同一份图案，不允许两套）。
 *
 * 没有 `screenshots` 与 `shortcuts`：前者要真机截图（我没有），后者要有真实快捷入口（现在没有）。
 * 清单里写不出来的东西，就不写。
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EXERCISE · 健身知识库",
    short_name: "EXERCISE",
    description: "肌肉、器械、动作、饮食与训练日志——本地优先，登录后可同步。",
    lang: "zh-CN",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0B0B0C",
    theme_color: "#0B0B0C",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
