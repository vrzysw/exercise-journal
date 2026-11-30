import { defineConfig, devices } from "@playwright/test";

/**
 * e2e 配置（M0-2 / M4-5）。
 *
 * 为什么单独起 3100：dev 模式下 Next 的冷编译会让断言时不时超时（阶段一踩过），
 * 所以 e2e 一律跑**生产构建**（npm run build && npm start）。
 *
 * 浏览器通道分两种环境：
 *   - 本机（Windows）：只有 Edge，没有 Chrome，`channel: "msedge"` 才起得来；
 *   - CI（ubuntu-latest）：没有 Edge，用 Playwright 自带 Chromium。
 *   所以通道不能写死，否则本机能跑、CI 必挂（或者反过来）。
 */
const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const IS_CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./tests/e2e",
  // 共用同一个本地服务，串行跑最稳；并行会让假数据播种互相干扰
  fullyParallel: false,
  workers: 1,
  forbidOnly: IS_CI,
  // CI 上给两次重试：这里跑的是单 worker 的真实浏览器，少数用例（删除→撤销、
  // 记完一条后读合计）依赖「上一步的界面已稳定」，机器慢一拍就会假红。
  // 真坏了仍然会红（三次都坏），但不再因为一次抖动挡住整条流水线。
  retries: IS_CI ? 2 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(IS_CI ? {} : { channel: "msedge" }),
  },
  projects: [
    IS_CI
      ? { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } }
      : { name: "desktop-edge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
  ],
  webServer: {
    command: "npm run build && npm start",
    url: BASE_URL,
    timeout: 180_000,
    reuseExistingServer: !IS_CI,
    env: { PORT: String(PORT) },
    stdout: "pipe",
    stderr: "pipe",
  },
});
