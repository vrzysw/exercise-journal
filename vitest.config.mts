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
  // 注意：不要指望这里能"打开 JSX"去单测渲染 .tsx 组件。
  // vitest 5 用的是 oxc 而不是 esbuild，写 esbuild: { jsx: "automatic" } 会被忽略并告警
  // （"Both esbuild and oxc options were set…"）；而 tsconfig 的 jsx 是 "preserve"（Next 需要），
  // import 任何 .tsx 都会报 "Failed to parse source … make sure to not set jsx to preserve"。
  // M1-5 的结论：单测只测纯 .ts 数据模块（见 src/components/atlas/muscle-map.data.ts），
  // 组件渲染正确性交给 Playwright（tests/e2e/atlas.spec.ts）。
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    reporters: ["default"],
    // 2026-12-17：67 个文件并行时，个别用动态 import 拉整条 store 的用例（如
    // outbox-badge / journal-seed-guard）在 5 秒默认超时下偶发超时，单跑 150ms 通过；
    // 15 秒在磁盘/CPU 被占满时仍偶发（实测 15025ms 卡在动态 import 编译，见 docs/38）。
    // 放宽到 30 秒，避免把「机器慢」误报成「代码坏」；真死循环仍会被 30 秒截断。
    testTimeout: 30000,
    hookTimeout: 30000,
    // 2026-12-17：本机 24 核默认开 24 个 worker，67 个文件同时冷启动会互相抢 CPU/磁盘，
    // journal-seed-guard 的动态 import 被拖到 30s 以上；限到 8 个 worker 后 67 文件全绿、84s。
    // CI（2 核）保持默认行为，不在这里改。
    ...(process.env.CI ? {} : { maxWorkers: 8 }),
  },
});
