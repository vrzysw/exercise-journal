import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * 单测配置（M0-2）。
 *
 * 只跑 tests/unit，环境是 node：
 * 被测的是"纯函数 + 仓储语义"，不需要 DOM。唯一需要浏览器全局的是
 * journal-storage，它自己懒读 window.localStorage，测试里塞一个假 window 就够。
 * e2e 走 Playwright（playwright.config.ts），两边不共用 include。
 *
 * 文件名用 .mts 而不是 .ts：package.json 没有 "type": "module"，
 * 这文件里是 ESM 语法，Vite 的 native config loader 会为此报警。
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    reporters: ["default"],
  },
});
