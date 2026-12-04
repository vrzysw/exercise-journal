/**
 * M8-0：给压测灌数据 / 清理数据。
 *
 * 设计约束（别改松）：
 * - **所有 id 带 `bench-` 前缀**：清理就是按前缀删，不需要另建账号之外的白名单；
 * - **默认 dry-run**：不加 `--yes` 只打印「会写多少条」，不碰云端；
 * - **凭据只从环境/`.env.bench.local` 读**：脚本里不出现邮箱、密码、key；
 * - 写完/清完都把行数报出来，方便和 loadtest 的读数对账。
 *
 * 用法：
 *   node scripts/seed-cloud.mjs --count 100              # 预演
 *   node scripts/seed-cloud.mjs --count 100 --yes        # 真写
 *   node scripts/seed-cloud.mjs --clean --yes            # 按前缀清理
 *
 * `.env.local` 不读；bench 专用文件是 `.env.bench.local`（已在 .gitignore 里）：
 *   BENCH_SUPABASE_URL=https://xxxx.supabase.co
 *   BENCH_SUPABASE_ANON_KEY=...
 *   BENCH_EMAIL=bench@example.com
 *   BENCH_PASSWORD=...
 */

import { readFileSync, existsSync } from "node:fs";

const BATCH = 100;
const PREFIX = "bench-";

function loadEnvFile(path = ".env.bench.local") {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function args() {
  const out = { count: 100, clean: false, yes: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--count") out.count = Number(argv[++i]);
    else if (argv[i] === "--clean") out.clean = true;
    else if (argv[i] === "--yes") out.yes = true;
  }
  if (!Number.isFinite(out.count) || out.count < 1) throw new Error("--count 要是正整数");
  return out;
}

function need(name) {
  const value = process.env[name];
  if (!value) throw new Error(`缺 ${name}（写进 .env.bench.local，不要提交）`);
  return value;
}

function daysAgo(days) {
  const date = new Date(Date.now() - days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

let env = null;

function loadEnv() {
  loadEnvFile();
  return {
    url: need("BENCH_SUPABASE_URL").replace(/\/$/, ""),
    key: need("BENCH_SUPABASE_ANON_KEY"),
    email: need("BENCH_EMAIL"),
    password: need("BENCH_PASSWORD"),
  };
}

async function signIn() {
  const response = await fetch(`${env.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.key, "content-type": "application/json" },
    body: JSON.stringify({ email: env.email, password: env.password }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    throw new Error(`登录失败（HTTP ${response.status}）：${body.error_description ?? body.msg ?? "未知"}`);
  }
  return { token: body.access_token, userId: body.user?.id };
}

function rest(token) {
  return async function request(path, init = {}) {
    const response = await fetch(`${env.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: env.key,
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        prefer: "return=minimal",
        ...(init.headers ?? {}),
      },
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`${init.method ?? "GET"} ${path} → HTTP ${response.status} ${text.slice(0, 200)}`);
    }
    // 默认就是 GET；之前只认显式 `method: "GET"`，把「数一数」读成了 null。
    if ((init.method ?? "GET") === "GET") return response.json();
    return null;
  };
}

async function insertBatched(request, table, rows) {
  for (let start = 0; start < rows.length; start += BATCH) {
    await request(table, { method: "POST", body: JSON.stringify(rows.slice(start, start + BATCH)) });
  }
  return rows.length;
}

async function clean(request) {
  const tables = ["workouts", "body_metrics", "diet_entries", "routines"];
  let total = 0;
  for (const table of tables) {
    // 子表靠 FK on delete cascade 跟着走
    const before = await request(`${table}?id=like.${encodeURIComponent(`${PREFIX}*`)}&select=id`);
    if (!before?.length) continue;
    await request(`${table}?id=like.${encodeURIComponent(`${PREFIX}*`)}`, { method: "DELETE" });
    total += before.length;
    console.log(`  清理 ${table}: ${before.length} 条`);
  }
  return total;
}

async function countBench(request) {
  let total = 0;
  for (const table of ["workouts", "body_metrics", "diet_entries", "routines"]) {
    const rows = await request(`${table}?id=like.${encodeURIComponent(`${PREFIX}*`)}&select=id`);
    // PostgREST 在空结果/204 时可能给 null，别让报数把整轮脚本带崩。
    total += (rows ?? []).length;
  }
  return total;
}

function buildRows(count, userId) {
  const workouts = [];
  const sets = [];
  for (let index = 0; index < count; index += 1) {
    const id = `${PREFIX}w-${String(index).padStart(4, "0")}`;
    const date = daysAgo(index % 365);
    workouts.push({
      owner_id: userId,
      id,
      date,
      session_name: `压测训练 ${index}`,
      duration_min: 45,
      note: null,
      revision: 1,
    });
    for (let position = 0; position < 3; position += 1) {
      sets.push({
        owner_id: userId,
        workout_id: id,
        position,
        exercise_id: "x-bench-press",
        reps: 8,
        weight_kg: 60,
      });
    }
  }
  const bodyMetrics = Array.from({ length: count }, (_, index) => ({
    owner_id: userId,
    id: `${PREFIX}m-${String(index).padStart(4, "0")}`,
    date: daysAgo(index % 365),
    weight_kg: 70,
    waist_cm: null,
    body_fat_pct: null,
    note: null,
    revision: 1,
  }));
  const dietEntries = Array.from({ length: count }, (_, index) => ({
    owner_id: userId,
    id: `${PREFIX}d-${String(index).padStart(4, "0")}`,
    date: daysAgo(index % 365),
    slot: "lunch",
    food_id: "fdc-chicken-breast",
    grams: 200,
  }));
  const routines = Array.from({ length: count }, (_, index) => ({
    owner_id: userId,
    id: `${PREFIX}r-${String(index).padStart(4, "0")}`,
    name: `压测计划 ${index}`,
    note: null,
    revision: 1,
  }));
  const routineItems = routines.map((routine) => ({
    owner_id: userId,
    routine_id: routine.id,
    position: 0,
    exercise_id: "x-bench-press",
    target_sets: 3,
    target_reps: 8,
    note: null,
  }));
  return { workouts, sets, bodyMetrics, dietEntries, routines, routineItems };
}

async function main() {
  env = loadEnv();
  const options = args();
  const { token, userId } = await signIn();
  const request = rest(token);
  const who = process.env.BENCH_EMAIL;
  console.log(`· 已登录 ${who}（user ${userId}）`);

  if (options.clean) {
    if (!options.yes) {
      const now = await countBench(request);
      console.log(`\n[预演] 当前 ${PREFIX}* 记录 ${now} 条（加 --yes 才会删）`);
      return;
    }
    const started = performance.now();
    const removed = await clean(request);
    console.log(`\n✓ 清理完成：${removed} 条，用时 ${Math.round(performance.now() - started)}ms`);
    return;
  }

  const rows = buildRows(options.count, userId);
  const plan = [
    ["workouts", rows.workouts.length],
    ["workout_sets", rows.sets.length],
    ["body_metrics", rows.bodyMetrics.length],
    ["diet_entries", rows.dietEntries.length],
    ["routines", rows.routines.length],
    ["routine_items", rows.routineItems.length],
  ];

  if (!options.yes) {
    console.log(`\n[预演] 将写入（${PREFIX}*）：`);
    for (const [table, count] of plan) console.log(`  ${table}: ${count} 条`);
    console.log("（加 --yes 才会真写）");
    return;
  }

  const started = performance.now();
  await insertBatched(request, "workouts", rows.workouts);
  await insertBatched(request, "workout_sets", rows.sets);
  await insertBatched(request, "body_metrics", rows.bodyMetrics);
  await insertBatched(request, "diet_entries", rows.dietEntries);
  await insertBatched(request, "routines", rows.routines);
  await insertBatched(request, "routine_items", rows.routineItems);

  const elapsed = Math.round(performance.now() - started);
  console.log(`\n✓ 写入完成：${plan.reduce((sum, [, n]) => sum + n, 0)} 条，用时 ${elapsed}ms`);
  console.log(`· 云端 ${PREFIX}* 记录：${await countBench(request)} 条`);
}

main().catch((error) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
