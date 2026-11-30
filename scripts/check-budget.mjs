/**
 * 首屏 JS 预算检查（docs/17 #5 的第一步：先把「体积」变成可断言的数字）。
 *
 * 为什么不用 Lighthouse 进 CI：Lighthouse 的 LCP/TBT 受机器负载影响，同一份代码
 * 在 CI 机器与本地能差一倍；把这种数字当门槛，只会得到「改一行注释就红」的假信号。
 * 体积是确定性的——同一个构建产物，gzip 后就是同一个字节数，所以先钉死它。
 * 真实运行时的 LCP/CLS 由 `tests/e2e/perf.spec.ts` 量，门槛故意放宽（见那个文件）。
 *
 * 用法：npm run build && npm run check:budget
 * 读数来源：`.next/app-build-manifest.json`（每个路由真正加载哪些 chunk）
 *          + `.next/static/chunks/*.js` 的 gzip 后大小。
 */
import { readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const ROOT = process.cwd();
const MANIFEST = join(ROOT, ".next", "app-build-manifest.json");
const BUDGETS = JSON.parse(readFileSync(join(ROOT, "budgets.json"), "utf8"));

function chunkKb(relPath) {
  const file = join(ROOT, ".next", relPath);
  try {
    statSync(file);
  } catch {
    return null; // 老构建残留的路径：忽略，但下面会统计
  }
  return gzipSync(readFileSync(file)).length / 1024;
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
} catch (error) {
  console.error(`[budget] 读不到 ${MANIFEST}：先跑 npm run build。`);
  console.error(String(error.message ?? error));
  process.exit(1);
}

/** 每个路由的 chunk 清单（去重） */
const routes = Object.entries(manifest.pages ?? {}).map(([route, chunks]) => ({
  route,
  chunks: [...new Set(chunks)],
}));

if (routes.length === 0) {
  console.error("[budget] 构建清单里没有任何路由，判定为构建异常。");
  process.exit(1);
}

/** 某条路由的 gzip 后总 KB */
function routeKb(route) {
  let total = 0;
  let missing = 0;
  for (const chunk of route.chunks) {
    const kb = chunkKb(chunk);
    if (kb === null) missing += 1;
    else total += kb;
  }
  return { total, missing };
}

const measured = routes
  .map((route) => ({ route: route.route, ...routeKb(route) }))
  .sort((a, b) => b.total - a.total);

// 「所有路由都加载」的那部分 = 共享基线（对应 Next 打印的 shared by all）
const chunkCount = new Map();
for (const route of routes) {
  for (const chunk of route.chunks) {
    chunkCount.set(chunk, (chunkCount.get(chunk) ?? 0) + 1);
  }
}
const sharedChunks = [...chunkCount.entries()]
  .filter(([, count]) => count === routes.length)
  .map(([chunk]) => chunk);
const sharedKb = sharedChunks.reduce((sum, chunk) => sum + (chunkKb(chunk) ?? 0), 0);

const failures = [];
if (sharedKb > BUDGETS.sharedKb) {
  failures.push(`共享基线 ${sharedKb.toFixed(1)} kB > 预算 ${BUDGETS.sharedKb} kB`);
}

for (const row of measured) {
  if (row.total > BUDGETS.routeKb) {
    failures.push(`${row.route} 首屏 ${row.total.toFixed(1)} kB > 预算 ${BUDGETS.routeKb} kB`);
  }
  if (row.missing > 0) {
    failures.push(`${row.route} 有 ${row.missing} 个 chunk 在磁盘上找不到（构建产物不完整）`);
  }
}

const lines = measured.slice(0, Number(BUDGETS.reportTop ?? 8));
console.log(`[budget] 共享基线 ${sharedKb.toFixed(1)} kB（预算 ${BUDGETS.sharedKb} kB，${sharedChunks.length} 个 chunk）`);
console.log(`[budget] 首屏最大的 ${lines.length} 条路由（预算每条 ≤ ${BUDGETS.routeKb} kB）：`);
for (const row of lines) {
  console.log(`  ${row.total.toFixed(1).padStart(7)} kB  ${row.route}`);
}

if (failures.length > 0) {
  console.error("[budget] ✗ 超预算：");
  for (const line of failures) console.error(`  - ${line}`);
  process.exit(1);
}

console.log("[budget] ✓ 全部在预算内");
