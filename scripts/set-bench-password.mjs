#!/usr/bin/env node
/**
 * 把压测账号口令写进 `.env.bench.local`（交互输入，不回显，不进聊天记录）。
 *
 * 为什么要有这个脚本：让用户手改 .env 文件经常「以为存了其实没存」，
 * 而口令又不该贴在聊天里；干脆让脚本读一遍、写回去、顺手验一次登录。
 *
 * 用法（仓库根目录）：
 *   node scripts/set-bench-password.mjs
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import readline from "node:readline";

const FILE = path.resolve(".env.bench.local");

if (!fs.existsSync(FILE)) {
  console.error("✗ 找不到 .env.bench.local（应该在仓库根目录）");
  process.exit(1);
}

const original = fs.readFileSync(FILE, "utf8");
const values = new Map();
for (const line of original.split(/\r?\n/)) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (match) values.set(match[1], match[2]);
}

function askHidden(label) {
  const stdin = process.stdin;
  const stdout = process.stdout;
  if (!stdin.isTTY) {
    // 非交互环境（比如管道）就退回普通行读取，至少不会卡死
    const rl = readline.createInterface({ input: stdin, output: stdout });
    return new Promise((resolve) => {
      rl.question(label, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    });
  }

  return new Promise((resolve, reject) => {
    stdout.write(label);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";

    const finish = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
      stdin.off("error", onError);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          finish();
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          finish();
          stdout.write("\n已取消。\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        if (ch < " ") continue;
        value += ch;
      }
    };
    const onError = reject;
    stdin.on("data", onData);
    stdin.on("error", onError);
  });
}

async function verifyLogin(password) {
  const base = (values.get("BENCH_SUPABASE_URL") ?? "").replace(/\/$/, "");
  const anon = values.get("BENCH_SUPABASE_ANON_KEY") ?? "";
  const email = values.get("BENCH_EMAIL") ?? "";
  if (!base || !anon || !email) return "跳过验证（URL / ANON_KEY / EMAIL 不全）";

  try {
    const response = await fetch(`${base}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: anon, "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (response.ok) return "登录验证通过（脚本可以用这个账号跑压测了）";
    const body = await response.text();
    if (response.status === 400 || response.status === 401) {
      return `登录验证失败（HTTP ${response.status}）：邮箱或口令不对，或这个邮箱还没注册过。云端原文：${body.slice(0, 160)}`;
    }
    return `登录验证没成功（HTTP ${response.status}）：${body.slice(0, 160)}`;
  } catch (error) {
    return `登录验证没发出去（网络问题）：${error instanceof Error ? error.message : String(error)}`;
  }
}

const password = await askHidden("压测账号口令（输入不回显，回车确认）：");
if (!password) {
  console.error("✗ 空口令，什么也没改。");
  process.exit(1);
}

const line = `BENCH_PASSWORD=${password}`;
const next = /^BENCH_PASSWORD=/m.test(original)
  ? original.replace(/^BENCH_PASSWORD=.*$/m, line)
  : `${original.replace(/\s*$/, "")}\n${line}\n`;
fs.writeFileSync(FILE, next, "utf8");

console.log(`✓ 已写入 .env.bench.local（口令 ${password.length} 个字符，不回显、不进聊天）`);
console.log(`· ${await verifyLogin(password)}`);
