import { defineConfig, devices } from "@playwright/test";

/**
 * e2e 配置（M0-2）。
 *
 * 为什么单独起 3100：dev 模式下 Next 的冷编译会让断言时不时超时（阶段一踩过），
 * 所以 e2e 一律跑**生产构建**（npm run build && npm start）。
 * 为什么 channel: "msedge"：这台机器只装了 Edge，没有 Chrome，
 * 而 data/devices 里的 chromium 通道会去找 Chromium 自带包 —— 找不到就是启动失败。
 */
const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  // 共用同一个本地服务，串行跑最稳；并行会让假数据播种互相干扰
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    channel: "msedge",
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop-edge",
      use: { ...devices["Desktop Edge"], channel: "msedge" },
    },
  ],
  webServer: {
    command: "npm run build && npm start",
    url: BASE_URL,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(PORT) },
    stdout: "pipe",
    stderr: "pipe",
  },
});
