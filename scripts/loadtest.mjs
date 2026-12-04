/**
 * M8-1：压测（不引 k6 / autocannon，Node 自带 fetch 够用）。
 *
 * 量的不是「服务器极限」，而是**我们现在这条链路在真实延迟下的手感**：
 *   - 每档并发跑固定时长，记录每个请求的耗时与结果；
 *   - 429 单独归类（限流说明压到了 Supabase 的免费档保护，不等于崩）；
 *   - 默认只读；写场景必须显式 `--write`，且写完按 `bench-load-` 前缀清掉。
 *
 * 用法：
 *   node scripts/loadtest.mjs --concurrency 1,10 --duration 15
 *   node scripts/loadtest.mjs --scenario S1 --concurrency 10 --duration 30
 *   node scripts/loadtest.mjs --write            # 含 S6/S7 写场景
 *
 * 输出：控制台 Markdown 表 + `bench-<时间>.json`（可进 docs/30 的对账）。
 */

import { readFileSync, existsSync, writeFileSync } from "node:fs";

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

function need(name) {
  const value = process.env[name];
  if (!value) throw new Error(`缺 ${name}（写进 .env.bench.local，不要提交）`);
  return value;
}

function args() {
  const out = { scenario: "all", concurrency: [1, 10], duration: 15, write: false };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--scenario") out.scenario = argv[++i];
    else if (argv[i] === "--concurrency") out.concurrency = argv[++i].split(",").map(Number).filter((n) => n > 0);
    else if (argv[i] === "--duration") out.duration = Number(argv[++i]);
    else if (argv[i] === "--write") out.write = true;
  }
  if (!out.concurrency.length) throw new Error("--concurrency 要是逗号分隔的正整数");
  if (!Number.isFinite(out.duration) || out.duration < 1) throw new Error("--duration 要 ≥1 秒");
  return out;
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

const RUN_ID = Date.now().toString(36);
const WRITE_ID = (n) => `bench-load-${RUN_ID}-${n}`;

async function signIn() {
  const started = performance.now();
  const response = await fetch(`${env.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.key, "content-type": "application/json" },
    body: JSON.stringify({ email: env.email, password: env.password }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    throw new Error(`登录失败（HTTP ${response.status}）：${body.error_description ?? body.msg ?? "未知"}`);
  }
  return { token: body.access_token, userId: body.user?.id, ms: performance.now() - started };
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
      const error = new Error(`${init.method ?? "GET"} ${path} → HTTP ${response.status} ${text.slice(0, 160)}`);
      error.status = response.status;
      throw error;
    }
    return init.method === "GET" || response.status !== 204 ? response.json().catch(() => null) : null;
  };
}

const WORKOUT_COLUMNS =
  "id,date,session_name,duration_min,note,revision,created_at,updated_at,sets:workout_sets(exercise_id,reps,weight_kg,rpe,position)";

function scenarioList(limit = 50) {
  return `workouts?select=${encodeURIComponent(WORKOUT_COLUMNS)}&order=date.desc,created_at.desc&limit=${limit}`;
}

const SCENARIOS = {
  /** S1 第一页训练（带组次嵌套） */
  S1: {
    kind: "read",
    run: (request) => request(scenarioList(50)),
  },
  /** S2 按 id 取一条训练（详情页） */
  S2: {
    kind: "read",
    run: async (request) => {
      const rows = await request(`workouts?select=id&limit=1&order=date.desc`);
      if (!rows?.[0]?.id) return null;
      return request(
        `workouts?select=${encodeURIComponent(WORKOUT_COLUMNS)}&id=eq.${encodeURIComponent(rows[0].id)}&limit=1`,
      );
    },
  },
  /** S3 第一页饮食 */
  S3: {
    kind: "read",
    run: (request) =>
      request("diet_entries?select=id,date,slot,food_id,grams,created_at&order=date.desc&limit=50"),
  },
  /** S4 身体指标（趋势图用） */
  S4: {
    kind: "read",
    run: (request) => request("body_metrics?select=id,date,weight_kg,waist_cm,body_fat_pct,note,created_at,revision&order=date.desc&limit=50"),
  },
  /** S5 训练计划（带条目嵌套） */
  S5: {
    kind: "read",
    run: (request) =>
      request(
        `routines?select=${encodeURIComponent("id,name,note,created_at,updated_at,revision,items:routine_items(exercise_id,target_sets,target_reps,note,position)")}&order=updated_at.desc&limit=50`,
      ),
  },
  /** S6 新建训练 + 组次（两次往返，写场景要先建数据） */
  S6: {
    kind: "write",
    run: async (request, index, userId) => {
      const id = WRITE_ID(index);
      await request("workouts", {
        method: "POST",
        body: JSON.stringify({
          // owner_id 没有数据库默认值（RLS 要求显式 = auth.uid()），漏了会 100% 400。
          owner_id: userId,
          id,
          date: new Date().toISOString().slice(0, 10),
          session_name: "压测写入",
          duration_min: 40,
          note: null,
          revision: 1,
        }),
      });
      await request("workout_sets", {
        method: "POST",
        body: JSON.stringify([
          {
            owner_id: userId,
            workout_id: id,
            position: 0,
            exercise_id: "x-bench-press",
            reps: 8,
            weight_kg: 60,
          },
        ]),
      });
    },
  },
  /** S7 更新训练（乐观锁 revision，写场景） */
  S7: {
    kind: "write",
    run: async (request) => {
      const rows = await request("workouts?select=id,revision,date,session_name,duration_min,note&order=date.desc&limit=1");
      const row = rows?.[0];
      if (!row) return null;
      await request(`workouts?id=eq.${encodeURIComponent(row.id)}&revision=eq.${row.revision}`, {
        method: "PATCH",
        body: JSON.stringify({ note: `压测 ${RUN_ID}`, revision: row.revision + 1 }),
      });
    },
  },
  /** S8 迁移/导入前的轻量清单（四张表各取两三列） */
  S8: {
    kind: "read",
    run: async (request) => {
      await Promise.all([
        request("workouts?select=id,date,session_name&limit=200"),
        request("body_metrics?select=id,date&limit=200"),
        request("diet_entries?select=id,date,slot&limit=200"),
        request("routines?select=id,name,updated_at&limit=200"),
      ]);
    },
  },
};

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}

async function runScenario(name, concurrency, durationSec, token, userId) {
  const scenario = SCENARIOS[name];
  const request = rest(token);
  const deadline = performance.now() + durationSec * 1000;
  const latencies = [];
  const statuses = new Map();
  let iterations = 0;
  let counter = 0;
  let sampleError = null;

  async function worker() {
    while (performance.now() < deadline) {
      const started = performance.now();
      let status = "ok";
      const index = userId ? `${counter++}` : "0";
      try {
        await scenario.run(request, index, userId);
      } catch (error) {
        if (error?.status === 429) status = "429";
        else if (error?.status >= 500) status = "5xx";
        else if (error?.status >= 400) status = "4xx";
        else status = "network";
        sampleError ??= error?.message ?? String(error);
      }
      latencies.push(performance.now() - started);
      statuses.set(status, (statuses.get(status) ?? 0) + 1);
      iterations += 1;
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const sorted = [...latencies].sort((a, b) => a - b);
  const errors = [...statuses.entries()].filter(([key]) => key !== "ok").reduce((sum, [, n]) => sum + n, 0);
  return {
    scenario: name,
    concurrency,
    iterations,
    rps: Number((iterations / durationSec).toFixed(2)),
    p50: Math.round(percentile(sorted, 0.5)),
    p95: Math.round(percentile(sorted, 0.95)),
    p99: Math.round(percentile(sorted, 0.99)),
    max: Math.round(sorted.at(-1) ?? 0),
    errorRate: iterations ? Number((errors / iterations).toFixed(3)) : 0,
    statuses: Object.fromEntries(statuses),
    sampleError,
  };
}

async function cleanup(token) {
  const request = rest(token);
  try {
    await request(`workouts?id=like.${encodeURIComponent(`bench-load-${RUN_ID}*`)}`, { method: "DELETE" });
  } catch (error) {
    console.warn(`· 清理压测写入失败（可手跑 DELETE）：${error.message}`);
  }
}

async function main() {
  env = loadEnv();
  const options = args();
  const session = await signIn();
  const names = options.scenario === "all" ? Object.keys(SCENARIOS) : [options.scenario.toUpperCase()];
  for (const name of names) {
    if (!SCENARIOS[name]) throw new Error(`未知场景 ${name}（可选：${Object.keys(SCENARIOS).join(", ")}）`);
    if (SCENARIOS[name].kind === "write" && !options.write) {
      throw new Error(`${name} 是写场景，要加 --write`);
    }
  }

  console.log(`· 登录 ${env.email}：${Math.round(session.ms)}ms`);
  console.log(`· 场景 ${names.join(", ")}；并发 ${options.concurrency.join("/")}；每档 ${options.duration}s\n`);

  const results = [];
  for (const concurrency of options.concurrency) {
    for (const name of names) {
      process.stdout.write(`  ${name} @${concurrency} … `);
      const result = await runScenario(name, concurrency, options.duration, session.token, session.userId);
      results.push(result);
      console.log(
        `p50 ${result.p50}ms · p95 ${result.p95}ms · ${result.rps}/s · 错误 ${(result.errorRate * 100).toFixed(1)}%`,
      );
    }
  }

  if (options.write) await cleanup(session.token);

  console.log("\n| 场景 | 并发 | 次数 | p50 | p95 | p99 | 错误率 |");
  console.log("|---|---|---|---|---|---|---|");
  for (const row of results) {
    console.log(
      `| ${row.scenario} | ${row.concurrency} | ${row.iterations} | ${row.p50}ms | ${row.p95}ms | ${row.p99}ms | ${(row.errorRate * 100).toFixed(1)}% |`,
    );
  }

  const payload = {
    kind: "exercise.bench",
    version: 1,
    at: new Date().toISOString(),
    base: env.url,
    durationSec: options.duration,
    results,
  };
  const file = `bench-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`\n✓ 读数写到 ${file}`);
}

main().catch((error) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
