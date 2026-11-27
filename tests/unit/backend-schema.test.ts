import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * M3-2：对迁移脚本做**静态**检查。
 *
 * 为什么能这样测：RLS 是否开启、策略是否覆盖四种操作、有没有给 anon 授权，
 * 这些在 SQL 文本里是**可判定的**。把「忘了 enable row level security」变成一条失败的断言，
 * 比在云端手动点一遍可靠——手动检查最容易漏的正是最后加的那张表。
 *
 * 这些断言不能替代真库验证（第 5 节的 SQL Editor 自检），但能挡住脚本本身的退化。
 */

const SQL = readFileSync(path.join(process.cwd(), "supabase/migrations/0001_init.sql"), "utf8");

/** 去注释后再断言：注释里出现 "anon" 不算授权 */
const BODY = SQL.replace(/--[^\n]*/g, "");

const TABLES = [
  "profiles",
  "workouts",
  "workout_sets",
  "body_metrics",
  "diet_entries",
  "routines",
  "routine_items",
] as const;

/** 主键里带 id 的表用 id = auth.uid()，其余用 owner_id = auth.uid() */
const OWNER_COLUMN = (table: string) => (table === "profiles" ? "id" : "owner_id");

/** 取某张表的建表语句原文（从 create 到第一处行首 `);`），用于按表断言列定义 */
function tableBlock(table: string): string {
  const start = BODY.indexOf(`create table if not exists public.${table} (`);
  expect(start, `找不到 ${table} 的建表语句`).toBeGreaterThanOrEqual(0);
  const end = BODY.indexOf("\n);", start);
  expect(end, `${table} 的建表语句没有收尾`).toBeGreaterThan(start);
  return BODY.slice(start, end);
}

describe("迁移脚本：七张表都建了", () => {
  it("每张表都有 create table if not exists", () => {
    for (const table of TABLES) {
      expect(BODY, `缺少 ${table} 的建表语句`).toContain(`create table if not exists public.${table} (`);
    }
  });

  it("没有多余的、不在清单里的表（改结构要同步改这份清单）", () => {
    const created = [...BODY.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
    expect([...created].sort()).toEqual([...TABLES].sort());
  });

  it("子表的主键里带 owner_id + 父 id + position", () => {
    expect(BODY).toMatch(/primary key \(owner_id, workout_id, position\)/);
    expect(BODY).toMatch(/primary key \(owner_id, routine_id, position\)/);
  });

  it("子表随父行级联删除（否则删训练会留下孤儿组次）", () => {
    expect(BODY).toMatch(
      /foreign key \(owner_id, workout_id\)\s+references public\.workouts \(owner_id, id\) on delete cascade/,
    );
    expect(BODY).toMatch(
      /foreign key \(owner_id, routine_id\)\s+references public\.routines \(owner_id, id\) on delete cascade/,
    );
  });

  it("日志实体的 id 用 text，只有 profiles 的 id 是 uuid", () => {
    // profiles.id 必须跟 auth.users.id 同类型，是唯一例外
    expect(tableBlock("profiles")).toMatch(/id uuid primary key references auth\.users/);
    for (const table of ["workouts", "body_metrics", "diet_entries", "routines"]) {
      expect(tableBlock(table), `${table}.id 应该是 text`).toContain("id text not null");
    }
  });
});

describe("迁移脚本：每张表都开了 RLS", () => {
  for (const table of TABLES) {
    it(`${table} 有 enable row level security`, () => {
      expect(BODY).toContain(`alter table public.${table} enable row level security;`);
    });
  }
});

describe("迁移脚本：四种操作策略齐全，且都只认本人", () => {
  for (const table of TABLES) {
    const column = OWNER_COLUMN(table);

    it(`${table} 有 select/insert/update/delete 四条策略`, () => {
      for (const action of ["select", "insert", "update", "delete"]) {
        expect(BODY, `缺少 ${table} 的 ${action} 策略`).toContain(
          `create policy ${table}_${action}_own on public.${table}`,
        );
      }
    });

    it(`${table} 的策略都按 ${column} = auth.uid() 过滤`, () => {
      const policies = [...BODY.matchAll(new RegExp(`create policy ${table}_\\w+_own on public\\.${table}[\\s\\S]*?;`, "g"))];
      expect(policies).toHaveLength(4);
      for (const [policy] of policies) {
        expect(policy).toContain(`${column} = auth.uid()`);
      }
    });

    it(`${table} 的 update 策略带 with check（只写 using 能被改走 owner_id）`, () => {
      const update = BODY.match(
        new RegExp(`create policy ${table}_update_own on public\\.${table}[\\s\\S]*?;`),
      );
      expect(update).not.toBeNull();
      expect(update?.[0]).toContain("with check");
    });

    it(`${table} 的策略只给 authenticated，不给 anon`, () => {
      const policies = [...BODY.matchAll(/create policy [\s\S]*?;/g)].map((m) => m[0]);
      expect(policies.some((policy) => /\bto anon\b/.test(policy))).toBe(false);
      expect(BODY).toContain(`revoke all on public.${table} from anon;`);
    });
  }
});

describe("迁移脚本：授权和触发器", () => {
  it("每张表都对 authenticated 显式 grant（建项目时关掉了自动暴露新表）", () => {
    for (const table of TABLES) {
      expect(BODY, `缺少 ${table} 的 grant`).toContain(
        `grant select, insert, update, delete on public.${table} to authenticated;`,
      );
    }
  });

  it("有 updated_at 触发器函数，且 workout / routine / body_metrics / profiles 都挂了", () => {
    expect(BODY).toContain("create or replace function public.set_updated_at()");
    for (const table of ["profiles", "workouts", "body_metrics", "routines"]) {
      expect(BODY).toContain(`create trigger ${table}_set_updated_at`);
    }
  });

  it("注册时自动建 profiles 行（靠 auth.users 上的触发器）", () => {
    expect(BODY).toContain("create trigger on_auth_user_created");
    expect(BODY).toContain("after insert on auth.users");
  });

  it("脚本可重复执行：建策略前先 drop", () => {
    const drops = [...BODY.matchAll(/drop policy if exists (\w+) on public\.\w+;/g)].map((m) => m[1]);
    expect(drops.length).toBeGreaterThanOrEqual(TABLES.length * 4);
  });
});
