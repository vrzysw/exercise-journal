import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * PWA 的静态守卫（M4-1）。
 *
 * Service Worker 与清单都是「配错了不会报错、只在真机上表现怪」的东西：
 * 清单少一个 icon 就是装到桌面一个白块，SW 把 POST 也拦了就是写完不生效。
 * 所以这里直接读源码做断言——不做运行时验证，因为运行时验证要靠真浏览器（那是 e2e 的事）。
 */

const ROOT = resolve(__dirname, "../..");
const swSource = readFileSync(resolve(ROOT, "public/sw.js"), "utf8");
const manifestSource = readFileSync(resolve(ROOT, "src/app/manifest.ts"), "utf8");

describe("public/sw.js", () => {
  it("兜底页的资源清单来自构建产物，而不是运行时用正则扫 HTML（docs/17 #24）", () => {
    // 清单优先读 /offline-assets.json（构建期算好的），正则只作 dev 兜底。
    // 断言必须盯住**真正的 fetch 调用**：注释里也提到了这个文件名，
    // 只写 toContain 会被注释蒙过去（红验证时踩到过）。
    expect(swSource).toMatch(/fetch\("\/offline-assets\.json"/);
    expect(swSource).toContain("Array.isArray(body?.assets)");
    expect(swSource).toContain("assets === null");

    // 构建命令里必须真的生成它，否则线上永远走不到清单这条路
    const pkg = readFileSync(resolve(ROOT, "package.json"), "utf8");
    expect(pkg).toContain("scripts/gen-offline-assets.mjs");

    // 生成脚本必须跟着 distDir 走：e2e 把构建目录改成 `.next-e2e`，
    // 读死 `.next` 会在 CI 里把 e2e 连坐成红（2026-12-01 run #26 就是这么红的）
    const gen = readFileSync(resolve(ROOT, "scripts/gen-offline-assets.mjs"), "utf8");
    expect(gen).toContain("process.env.NEXT_DIST_DIR");
  });
  it("预缓存里有离线兜底页与清单", () => {
    expect(swSource).toContain('"/offline"');
    expect(swSource).toContain('"/manifest.webmanifest"');
    expect(swSource).toContain('"/"');
  });

  it("清单里声明的三个图标都在预缓存里（含 maskable）", () => {
    expect(swSource).toContain('"/icons/icon-192.png"');
    expect(swSource).toContain('"/icons/icon-512.png"');
    expect(swSource).toContain('"/icons/icon-maskable-512.png"');
  });

  it("非 GET 请求直接放行，不拦写操作", () => {
    expect(swSource).toMatch(/if\s*\(\s*request\.method\s*!==\s*"GET"\s*\)\s*return;/);
  });

  it("跨域请求不接管（Supabase 的 /auth、/rest 交给离线队列）", () => {
    expect(swSource).toContain("url.origin !== self.location.origin");
    expect(swSource).toContain("return;");
  });

  it("导航请求是网络优先，失败才落缓存", () => {
    expect(swSource).toContain('request.mode === "navigate"');
    expect(swSource).toMatch(/try\s*\{[\s\S]*?await fetch\(request\)/);
    expect(swSource).toContain('const own = await cache.match(request)');
  });

  it("没缓存过的页要重定向到 /offline，不能拿首页顶替", () => {
    // 顶替（返回 /offline 的 HTML 但当 /privacy 的响应）会让 Next 客户端路由按地址栏去要 RSC 数据、
    // 拿不到就抛错，最后看到「整个壳子崩了」——所以必须 302，让地址栏与内容一致。
    const redirectAt = swSource.indexOf("Response.redirect(");
    expect(redirectAt).toBeGreaterThan(-1);
    expect(swSource).toContain('new URL("/offline", self.location.origin)');
    // 重定向必须排在「退回首页缓存」之前
    const shellAt = swSource.indexOf('cache.match("/")');
    expect(shellAt).toBeGreaterThan(redirectAt);
  });

  it("静态资源带哈希才敢缓存优先", () => {
    expect(swSource).toContain('url.pathname.startsWith("/_next/static/")');
  });

  it("换版本号会清掉旧缓存", () => {
    expect(swSource).toMatch(/const VERSION = "exercise-shell-v\d+"/);
    expect(swSource).toMatch(/caches\.delete\(key\)/);
  });

  it("兜底页的 JS chunk 也要预缓存（只存 HTML 会 ChunkLoadError → 整个壳子崩了）", () => {
    expect(swSource).toContain('fetch("/offline", { cache: "reload" })');
    expect(swSource).toContain("/_next/static/");
    // 必须把命中的静态资源逐个 cache.add，而不是只 put 一个 HTML
    // （M4-13 之后集合名从 assets 改成 set：清单与正则兜底两条路都往这个集合里加）
    expect(swSource).toMatch(/set\.add\(match\[0\]\)/);
    expect(swSource).toMatch(/\[\.\.\.set\]\.map/);
  });
});

describe("src/app/manifest.ts", () => {
  it("独立窗口 + 中文", () => {
    expect(manifestSource).toContain('display: "standalone"');
    expect(manifestSource).toContain('lang: "zh-CN"');
    expect(manifestSource).toContain('start_url: "/"');
  });

  it("背景色与主题色跟 globals.css 的 --bg 对齐（#0B0B0C）", () => {
    const occurrences = manifestSource.match(/"#0B0B0C"/g) ?? [];
    expect(occurrences.length).toBeGreaterThanOrEqual(2);
  });

  it("三个图标：192 / 512 / maskable", () => {
    expect(manifestSource).toContain('sizes: "192x192"');
    expect(manifestSource).toContain('sizes: "512x512"');
    expect(manifestSource).toContain('purpose: "maskable"');
  });

  /**
   * docs/17 #8 #9：screenshots 与 shortcuts 在 2026-12-01 补上了。
   * 原来这条断言的是「没有编造」——即干脆不写。现在写了，就该换个更强的口径：
   * **引用的每一个文件都必须真实存在**，图标也一样。宁可让测试红，也不许清单里出现 404 的图。
   */
  it("screenshots 与 shortcuts 引用的文件真实存在（不许编造路径）", () => {
    const shots = [...manifestSource.matchAll(/src:\s*"([^"]+)"/g)].map((m) => m[1]);
    expect(shots.length).toBeGreaterThan(0);
    for (const src of shots) {
      expect(existsSync(resolve(ROOT, "public", src.replace(/^\//, ""))), `缺文件：${src}`).toBe(true);
    }

    // 快捷方式的 url 必须是站内真实路由（以 / 开头、不带协议）
    const urls = [...manifestSource.matchAll(/url:\s*"([^"]+)"/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url.startsWith("/")).toBe(true);
      expect(url).not.toMatch(/^\/\//);
    }
  });
});

describe("布局巡检的范围", () => {
  const pkg = readFileSync(resolve(ROOT, "package.json"), "utf8");

  it("audit:layout 必须把 /offline 也量一遍", () => {
    // 断网时唯一能看到的页面，最不该在手机上有横向滚动
    expect(pkg).toContain("/offline");
  });
});

describe("离线时的 RSC 预取静音（docs/17 #23）", () => {
  it("断网时把 RSC 预取直接回 204，而且必须 respondWith", () => {
    expect(swSource).toContain('request.headers.get("rsc") === "1"');
    expect(swSource).toContain("self.navigator.onLine === false");
    // 只 return 不 respondWith 等于放行给浏览器——网络照发、控制台照样红
    expect(swSource).toMatch(/respondWith\(new Response\(null, \{ status: 204 \}\)\)/);
  });

  it("这条短路排在导航与静态策略之前（否则预取已经被别的分支接走）", () => {
    const rscIndex = swSource.indexOf('request.headers.get("rsc")');
    const navigateIndex = swSource.indexOf('request.mode === "navigate"');
    expect(rscIndex).toBeGreaterThan(0);
    expect(navigateIndex).toBeGreaterThan(rscIndex);
  });
});
