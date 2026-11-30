import type { MetadataRoute } from "next";

/**
 * PWA 清单（M4-1，screenshots/shortcuts 由 docs/17 #8 #9 于 2026-12-01 补上）。
 *
 * 三个数值刻意写死，因为它们在别处有对应物，改一处必须改另一处：
 * - `background_color` / `theme_color` = `globals.css` 里的 `--bg`（11 11 12 → #0B0B0C）；
 * - `icons` 指向 `public/icons/`，由 `npm run icons` 从 `src/app/icon.svg` 现导（同一份图案，不允许两套）。
 *
 * `screenshots` 是**真截图**（`.cache/shots-manifest.mjs` 用 msedge 拍的 390×844 与 1280×800，
 * deviceScaleFactor=2 所以像素是 780×1688 / 2560×1600）。安装对话框会拿它们当预览，
 * 摆假图等于骗人，所以尺寸要跟文件对得上。
 *
 * `shortcuts` 只放三个**真的会天天用**的入口：记一笔、进度、用餐。
 * 不多写——长按图标弹出来的每一个都应该是能一键到位的地方。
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
    screenshots: [
      {
        src: "/screenshots/app-narrow.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: "首页：四大方向的入口",
      },
      {
        src: "/screenshots/app-wide.png",
        sizes: "2560x1600",
        type: "image/png",
        form_factor: "wide",
        label: "首页：宽屏布局",
      },
    ],
    shortcuts: [
      {
        name: "记一笔",
        short_name: "记一笔",
        description: "记下今天这次训练",
        url: "/journal/new",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "训练进度",
        short_name: "进度",
        description: "按动作看纪录与走势",
        url: "/journal/progress",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "健身用餐",
        short_name: "用餐",
        description: "食物库与餐次搭配",
        url: "/nutrition",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
