/**
 * 保存一次「云端模式」的登录态，供 e2e 复用（docs/17 #29 的 A 方案）。
 *
 * 为什么是这个办法（而不是管理端 `generateLink`）：
 * 生成登录链接要 `service_role` 密钥，而本项目的纪律是「secret 永不见」（docs/15 §2 第五条）。
 * 所以退一步：**人工登录一次**，把浏览器状态存下来，之后 e2e 直接复用。
 *
 * 为什么用「持久化配置目录」而不是每次开一个干净浏览器：
 * 首次踩过的坑——脚本开干净上下文、用户在里面登录、脚本判定成功却存出了
 * `{"cookies":[],"origins":[]}`（36 字节的空文件），因为那个上下文里的会话没被正确读到。
 * 用固定的用户配置目录（`.cache/auth-profile/`）之后：登录一次就长期存在，
 * 存状态只是把配置目录里的会话抄一份出去，失败了也能直接再抄，不必重新点邮件。
 *
 * 用法（PowerShell）：
 *   $env:CLOUD_E2E_BASE='http://localhost:3000'   # 必须与登录时的 origin 一致
 *   npm run auth:state
 *   npx playwright test tests/e2e/cloud.spec.ts
 *
 * 注意：localStorage/cookie 都是按 origin 隔离的（localhost 与 127.0.0.1 是两个站点），
 * 所以保存的 origin 必须和跑 e2e 时一致，否则「看起来登录了、其实没有」。
 */
import fs from "node:fs";
import path from "node:path";

import { chromium } from "@playwright/test";

const BASE = (process.env.CLOUD_E2E_BASE || "http://localhost:3000").replace(/\/$/, "");
const PROFILE_DIR = ".cache/auth-profile";
const OUT_DIR = "tests/e2e/.auth";
const OUT = path.join(OUT_DIR, "state.json");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const TIMEOUT_MS = 10 * 60 * 1000;
// 真正的会话 cookie 只有这两种形状：
//   sb-<ref>-auth-token
//   sb-<ref>-auth-token.0 / .1（值太大时 @supabase/ssr 会分块）
// 注意别写成 /^sb-.*-auth-token/：那样会把 sb-…-auth-token-code-verifier
// 也算成会话——2026-11-30 就是这样误判出「成功了」，存下来 72 条 cookie 里
// 全是 QQ 邮箱与 code-verifier，一条会话都没有。
const SESSION_COOKIE = /^sb-.*-auth-token(\.\d+)?$/;

fs.mkdirSync(PROFILE_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 先确认「网站真的开着」：服务没起时直接开浏览器，只会甩一段 stack trace 给用户看。
// 只对本地地址做这一步：线上域名（vercel）在本机要走代理，Node 的 fetch 不走系统代理，会误报打不开。
const IS_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE);
if (IS_LOCAL) {
  try {
    const probe = await fetch(`${BASE}/login`, { method: "GET", signal: AbortSignal.timeout(5000) });
    if (!probe.ok) throw new Error(`HTTP ${probe.status}`);
  } catch (error) {
    console.error(`\n✗ ${BASE} 打不开（${error instanceof Error ? error.message : String(error)}）。\n`);
    console.error("先把它跑起来，再重跑这条命令：");
    console.error("  npm run dev        # 或  npm run build && npm start\n");
    console.error("两个终端的分工：一个跑网站（这个窗口别关），另一个跑 npm run auth:state。\n");
    process.exit(1);
  }
}

const context = await chromium.launchPersistentContext(PROFILE_DIR, {
  executablePath: process.platform === "win32" ? EDGE : undefined,
  headless: false,
  viewport: { width: 1280, height: 900 },
});

const pages = context.pages();
const page = pages[0] ?? (await context.newPage());

const sessionCookies = async () =>
  (await context.cookies(BASE)).filter((cookie) => SESSION_COOKIE.test(cookie.name));

/**
 * 判「这个上下文里到底有没有登录」：cookie 与 localStorage 都算。
 * 只盯 cookie 会误判——@supabase/ssr 在部分路径下把会话写进 localStorage，
 * 只盯页头又会把「还没 hydrate」当成没登录。所以两个都看，并且**存出来的文件必须非空**。
 */
const inspect = async () => {
  const cookies = await sessionCookies();
  let storageKeys = [];
  let url = "";
  let remoteFlag = 0;
  try {
    url = page.url();
    storageKeys = await page.evaluate(() => Object.keys(window.localStorage));
    remoteFlag = await page.locator('[data-account-mode="remote"]').first().count();
  } catch {
    /* 页面被关掉时忽略 */
  }
  return { cookies, storageKeys, url, remoteFlag };
};

const save = async (why) => {
  const before = await inspect();
  if (before.cookies.length === 0) {
    console.error("✗ 现在没有真正的会话 cookie（只有 code-verifier 之类不算）——不保存，继续等。");
    return false;
  }
  await context.storageState({ path: OUT });
  const state = JSON.parse(fs.readFileSync(OUT, "utf8"));
  const bytes = fs.statSync(OUT).size;
  const sessionCookiesInFile = state.cookies.filter((cookie) => SESSION_COOKIE.test(cookie.name));
  const storageCount = state.origins.reduce((sum, o) => sum + o.localStorage.length, 0);

  if (sessionCookiesInFile.length === 0 && storageCount === 0) {
    console.error("✗ 存出来的文件里没有会话（只有别的 cookie）——不保留这份，继续等。");
    fs.rmSync(OUT, { force: true });
    return false;
  }

  console.log(`✓ 已保存登录态：${OUT}（${bytes} 字节，origin ${BASE}，依据：${why}）`);
  console.log(`  会话 cookie ${sessionCookiesInFile.length} 条 / 全部 cookie ${state.cookies.length} 条 · localStorage ${storageCount} 项`);
  console.log(`  存盘前页面：${before.url || "(未知)"}`);
  console.log("  这个目录已在 .gitignore 里，不会被提交。");
  return true;
};

// 已经登录过（持久化配置里还有会话）就直接抄，不必再点邮件
{
  const now = await inspect();
  if (now.cookies.length > 0 || now.storageKeys.some((key) => SESSION_COOKIE.test(key))) {
    console.log("✓ 这个浏览器的配置里已经有会话了，直接保存。");
    const ok = await save("已有会话");
    await context.close();
    process.exit(ok ? 0 : 1);
  }
}

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });

console.log(`\n① 窗口已停在 ${BASE}/login ——在这里填邮箱、等邮件、点链接。`);
console.log('② 成功的标志：页头右上出现你的邮箱（data-account-mode="remote"）。');
console.log("③ 我最多等 10 分钟；成功后自动存盘并关窗。每 10 秒打印一行现场状态。\n");

const started = Date.now();
let lastUrl = page.url();
let tick = 0;

while (Date.now() - started < TIMEOUT_MS) {
  const now = await inspect();
  lastUrl = now.url || lastUrl;

  if (now.cookies.length > 0 || now.storageKeys.some((key) => SESSION_COOKIE.test(key))) {
    // 一出现会话就立刻抄，绝不先 reload ——
    // reload 会触发一次 token 刷新，魔法链接已经用过、刷新失败时 @supabase/ssr 会顺手把 cookie 清掉，
    // 于是「检测到了但存出来是空文件」（2026-11-30 实测踩过）。
    if (await save("刚完成登录")) {
      await context.close();
      process.exit(0);
    }
  } else if (now.remoteFlag > 0) {
    // 页头说是云端模式、但上下文里还没抓到会话：可能刚跳转，再等等
    tick += 1;
    if (tick % 5 === 0) {
      console.log(`… 页头已是云端模式，但会话还没落到 cookie/localStorage（页面：${now.url}）`);
    }
  } else if (tick === 0 || Date.now() - started > tick * 10_000) {
    tick += 1;
    console.log(
      `… 等待中（页面：${now.url || "已关闭"}，cookie ${now.cookies.length} 条，localStorage ${now.storageKeys.length} 项）`,
    );
  }

  await page.waitForTimeout(500);
}

console.error("✗ 10 分钟内没等到登录完成。什么都没保存。");
console.error(`  最后停在：${lastUrl || "(页面已关闭)"}`);
console.error("  常见原因：登录是在**别的浏览器/别的窗口**里做的——必须用这个窗口。");
await context.close();
process.exit(1);
