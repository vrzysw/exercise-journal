import { readFileSync } from "node:fs";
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
    expect(swSource).toContain('cache.match("/offline")');
  });

  it("静态资源带哈希才敢缓存优先", () => {
    expect(swSource).toContain('url.pathname.startsWith("/_next/static/")');
  });

  it("换版本号会清掉旧缓存", () => {
    expect(swSource).toContain('const VERSION = "exercise-shell-v1"');
    expect(swSource).toMatch(/caches\.delete\(key\)/);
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

  it("没有编造 screenshots 与 shortcuts", () => {
    expect(manifestSource).not.toMatch(/screenshots\s*:/);
    expect(manifestSource).not.toMatch(/shortcuts\s*:/);
  });
});

describe("布局巡检的范围", () => {
  const pkg = readFileSync(resolve(ROOT, "package.json"), "utf8");

  it("audit:layout 必须把 /offline 也量一遍", () => {
    // 断网时唯一能看到的页面，最不该在手机上有横向滚动
    expect(pkg).toContain("/offline");
  });
});
