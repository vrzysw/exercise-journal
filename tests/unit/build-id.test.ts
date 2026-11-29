import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 构建号必须真的被注入、真的显示在页脚。
 *
 * 为什么值得一条测试：2026-11-29 有一轮线上排错，本地已修但浏览器拿着旧 chunk，
 * 双方都以为对方没更新。页脚显示 commit 短哈希之后，「看到的是哪一版」能一句话确认——
 * 这条测试守的是「别哪天顺手把页脚那行删掉」。
 */

const ROOT = process.cwd();

function read(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

describe("构建号", () => {
  it("next.config.mjs 把 NEXT_PUBLIC_BUILD_ID 注入客户端", () => {
    const config = read("next.config.mjs");
    expect(config).toContain("NEXT_PUBLIC_BUILD_ID");
    expect(config).toContain("VERCEL_GIT_COMMIT_SHA");
    expect(config).toContain("git rev-parse --short HEAD");
  });

  it("页脚显示构建号，并带 data-build-id 便于自动核对", () => {
    const footer = read("src/components/shell/SiteFooter.tsx");
    expect(footer).toContain("data-build-id");
    expect(footer).toContain("process.env.NEXT_PUBLIC_BUILD_ID");
    // 本地没配时要有兜底，不能渲染出空字符串
    expect(footer).toContain('"dev"');
  });
});
