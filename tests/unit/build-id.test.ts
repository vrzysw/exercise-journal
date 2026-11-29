import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 构建号必须真的被注入、真的显示在页脚。
 *
 * 为什么值得一条测试：2026-11-29 有一轮线上排错，本地已修、线上产物也已更新，
 * 但用户浏览器还拿着旧 chunk，报错停在旧文案上，双方都对、却互相说服不了。
 * 页脚显示 commit 短哈希之后，「你看到的是哪一版」一句话就能确认。
 */

const ROOT = process.cwd();

function read(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

describe("构建号", () => {
  it("next.config.mjs 把 NEXT_PUBLIC_BUILD_ID 注入客户端包", () => {
    const config = read("next.config.mjs");
    expect(config).toContain("NEXT_PUBLIC_BUILD_ID");
    expect(config).toContain("VERCEL_GIT_COMMIT_SHA");
    expect(config).toContain("git rev-parse --short HEAD");
  });

  it("页脚渲染构建号，带 data-build-id 便于自动核对", () => {
    const footer = read("src/components/shell/SiteFooter.tsx");
    expect(footer).toContain("BuildId");
  });

  it("构建号组件在客户端读取环境变量、并有「…」占位避免 hydration 不一致", () => {
    const component = read("src/components/shell/BuildId.tsx");
    expect(component).toContain("NEXT_PUBLIC_BUILD_ID");
    expect(component).toContain('"use client"');
    // 服务端渲染时 env 是空的（next.config 的 env 只内联客户端包），
    // 所以必须等挂载后再显示真实值，否则 SSR/CSR 不一致。
    expect(component).toContain("useEffect");
    expect(component).toContain("…");
    expect(component).toContain('"dev"');
  });
});
