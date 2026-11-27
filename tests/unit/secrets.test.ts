import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 密钥卫生守卫（M3-2 补）。
 *
 * 起因很具体：2026-11-27 建项目时，`sb_secret_…`（绕过 RLS 的数据库管理员钥匙）
 * 被整串贴进了对话。事后我们确认它没有进仓库，但「这次没进」不等于「下次不会进」。
 * 所以把这条纪律变成断言：
 *
 *   1. `src/` 里不许出现真的密钥字面值、也不许去读 service_role 变量
 *      （只允许在注释里提到"这件事"——禁词式的守卫会逼人把注释写含糊）；
 *   2. `.env.example` 只有变量名、没有值（它是会提交的）；
 *   3. 文档里必须留着这次事故的记录（删掉记录等于让下一个人重犯）。
 *
 * 这些断言读的是静态文本，不需要联网，也不会碰到 `.env.local`（那是本机的、被 gitignore 的）。
 */

const ROOT = process.cwd();

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const SRC_FILES = walk(path.join(ROOT, "src"));

/**
 * 只拦「真东西」，不拦「提到这件事」。
 *
 * 第一版把 `/service_role/i` 当成禁词，结果 `src/lib/supabase/env.ts` 里那句
 * 「SUPABASE_SERVICE_ROLE_KEY 永远不许出现在这里」的注释把守卫自己绊倒了（M3-3 当场抓到）。
 * 禁词式的守卫最后只有两个结局：要么逼着大家把注释写含糊，要么被 `// eslint-disable` 绕过。
 * 所以改成拦三类**可真出事**的东西：
 *   1. 新版 secret key 的字面值（`sb_secret_…`）；
 *   2. JWT 形态的密钥（anon / service 两把都是这个形状）；
 *   3. 真正去**读** service_role 环境变量的代码（前端永远不需要）。
 */
const SECRET_VALUE_PATTERNS = [
  /sb_secret_[A-Za-z0-9_-]{8,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\./,
];
const SERVICE_ROLE_READ =
  /process\.env\.SUPABASE_SERVICE_ROLE_KEY|process\.env\[\s*["']SUPABASE_SERVICE_ROLE_KEY/;

describe("密钥卫生：src/ 里不许出现真的密钥", () => {
  it("扫到的源码文件数量是像样的（防止 walk 写错、扫了 0 个文件还全绿）", () => {
    expect(SRC_FILES.length).toBeGreaterThan(40);
  });

  it("没有任何源文件里躺着 secret key 或 JWT 字面值", () => {
    const offenders = SRC_FILES.filter((file) => {
      const text = readFileSync(file, "utf8");
      return SECRET_VALUE_PATTERNS.some((pattern) => pattern.test(text));
    }).map((file) => path.relative(ROOT, file));

    expect(offenders, `这些文件里出现了密钥字面值：${offenders.join(", ")}`).toEqual([]);
  });

  it("没有任何源文件去读 service_role 环境变量（前端拿到它就是灾难）", () => {
    const offenders = SRC_FILES.filter((file) =>
      SERVICE_ROLE_READ.test(readFileSync(file, "utf8")),
    ).map((file) => path.relative(ROOT, file));

    expect(offenders, `这些文件读了 service_role：${offenders.join(", ")}`).toEqual([]);
  });
});

describe(".env.example：只有名字，没有值", () => {
  const example = readFileSync(path.join(ROOT, ".env.example"), "utf8");
  const assignments = example
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[A-Z][A-Z0-9_]*=/.test(line));

  it("三个变量名都在", () => {
    const names = assignments.map((line) => line.split("=")[0].trim()).sort();
    expect(names).toEqual([
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
    ]);
  });

  it("一个值都没填（这个文件是要提交的）", () => {
    const withValue = assignments.filter((line) => line.slice(line.indexOf("=") + 1).trim() !== "");
    expect(withValue, `这些行填了值：${withValue.join(" | ")}`).toEqual([]);
  });
});

describe("文档：事故记录必须留着", () => {
  const doc = readFileSync(path.join(ROOT, "docs/14-backend.md"), "utf8");

  it("§6.1 记录了 secret key 泄露与处置", () => {
    expect(doc).toContain("事故记录");
    expect(doc).toContain("sb_secret");
    expect(doc).toContain("撤销");
  });

  it("§9 有真库验收读数，并且明说 b_sees 待补（不许假装验完）", () => {
    expect(doc).toContain("b_sees");
    expect(doc).toContain("结构核对（真库）");
  });
});
