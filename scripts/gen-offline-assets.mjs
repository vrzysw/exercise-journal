/**
 * 生成 `/offline` 兜底页的资源清单（docs/17 #24）。
 *
 * 之前 SW 在 install 时用正则扫 `/offline` 的 HTML 找 `_next/static/...`——
 * 那个做法有两个隐患：Next 哪天改成相对路径、或把 chunk 写进内联脚本，
 * 正则就静默漏缓存，症状是「断网时整个壳子崩了」（M4-1 那次就是这样）。
 *
 * 现在改成**构建期**算好一份清单，SW 只负责「按清单预缓存」：
 *   · 读生产构建产物（`app-build-manifest.json` 里 `/offline` 的 chunk 列表）
 *   · 再补上 HTML 里 `<link rel="stylesheet">` 指向的 CSS
 *   · 任何一步拿不到东西就**直接失败**（绝不写出一份空清单，假装成功）
 *
 * 输出 `public/offline-assets.json`（构建产物，已 gitignore；dev 下不存在时
 * SW 会退回旧的正则路径，所以开发时不至于断）。
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// 构建目录可能是被改过的（`next.config.mjs` 的 `distDir`，e2e 用 `.next-e2e`
// 就是为了别把 dev 正在用的 `.next` 覆盖掉）。这里必须跟着走，否则在 e2e 里
// `npm run build` 会去读一个不存在的 `.next`，把整轮测试连坐成红。
const DIST = process.env.NEXT_DIST_DIR || ".next";
const MANIFEST = `${DIST}/app-build-manifest.json`;
const OFFLINE_HTML = `${DIST}/server/app/offline.html`;
const OUT = "public/offline-assets.json";

function die(message) {
  console.error(`[offline-assets] ${message}`);
  process.exit(1);
}

if (!existsSync(MANIFEST)) die(`找不到 ${MANIFEST} —— 这条命令必须紧跟 next build 跑`);
if (!existsSync(OFFLINE_HTML)) die(`找不到 ${OFFLINE_HTML} —— /offline 没构建出来？`);

const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
// App Router 的键带 `/page` 后缀（`/offline/page`），历史版本是 `/offline`——两种都认
const chunks = manifest.pages?.["/offline/page"] ?? manifest.pages?.["/offline"];
if (!Array.isArray(chunks) || chunks.length === 0) {
  die("构建清单里没有 /offline 的 chunk —— 路由改过名？");
}

const assets = new Set();
for (const chunk of chunks) {
  if (typeof chunk !== "string" || !chunk.startsWith("static/")) {
    die(`/offline 的 chunk 路径不认识：${String(chunk)}`);
  }
  assets.add(`/_next/${chunk}`);
}

// CSS 不在 app-build-manifest 里，从 HTML 里取（**构建期**扫一次，不是运行时）
const html = readFileSync(OFFLINE_HTML, "utf8");
for (const match of html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)) {
  const href = match[1];
  if (!href.startsWith("/_next/static/")) die(`样式表路径不认识：${href}`);
  assets.add(href);
}

const list = [...assets].sort();
if (list.length === 0) die("算出来的清单是空的");

writeFileSync(
  OUT,
  `${JSON.stringify({ generatedAt: new Date().toISOString(), assets: list }, null, 2)}\n`,
  "utf8",
);
console.log(`[offline-assets] ${list.length} 个文件 → ${OUT}`);
