/**
 * 保存一次「云端模式」的登录态，供 e2e 复用（docs/17 #29 的 A 方案）。
 *
 * 为什么是这个办法（而不是管理端 `generateLink`）：
 * 生成登录链接要 `service_role` 密钥，而本项目的纪律是「secret 永不见」（docs/15 §2 第五条）。
 * 所以退一步：**人工登录一次**，把浏览器状态存下来，之后 e2e 直接复用。
 * Supabase 的 refresh token 有效期以周计，所以大概几周才需要重存一次。
 *
 * 用法（PowerShell）：
 *   $env:CLOUD_E2E_BASE='http://localhost:3000'   # 必须是登录时用的那个 origin
 *   npm run auth:state                              # 弹有头浏览器，人工点邮件里的链接
 *   npm run test:e2e -- tests/e2e/cloud.spec.ts     # 复用状态文件跑云端用例
 *
 * 注意：localStorage 是按 origin 隔离的（localhost 与 127.0.0.1 是两个站点），
 * 所以这里保存的 origin 必须和跑 e2e 时一致，否则「看起来登录了、其实没有」。
 */
import fs from "node:fs";
import path from "node:path";

import { chromium } from "@playwright/test";

const BASE = (process.env.CLOUD_E2E_BASE || "http://localhost:3000").replace(/\/$/, "");
const OUT_DIR = "tests/e2e/.auth";
const OUT = path.join(OUT_DIR, "state.json");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const TIMEOUT_MS = 10 * 60 * 1000;

fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.platform === "win32" ? EDGE : undefined,
  headless: false,
});

const context = await browser.newContext();
const page = await context.newPage();

console.log(`\n① 打开 ${BASE}/login ——在浏览器里填邮箱、等邮件、点链接完成登录。`);
console.log("② 登录成功的标志：页头右上出现你的邮箱（data-account-mode=\"remote\"）。");
console.log("③ 我在这里等，最多 10 分钟；登录完成后会自动存状态并关窗。\n");

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });

const started = Date.now();
let ok = false;
while (Date.now() - started < TIMEOUT_MS) {
  const remote = await page.locator('[data-account-mode="remote"]').first().count();
  if (remote > 0) {
    ok = true;
    break;
  }
  await page.waitForTimeout(2000);
}

if (!ok) {
  console.error("✗ 10 分钟内没等到登录完成（页头没有出现邮箱）。什么都没保存。");
  await browser.close();
  process.exit(1);
}

await context.storageState({ path: OUT });
const bytes = fs.statSync(OUT).size;
console.log(`✓ 已保存登录态：${OUT}（${bytes} 字节，origin ${BASE}）`);
console.log("  这个目录已在 .gitignore 里，不会被提交。");
await browser.close();
