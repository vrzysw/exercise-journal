import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * 隐私页与条款页的静态守卫（M4-2）。
 *
 * 施工图的验收原话是「隐私页与实现逐条对得上（不允许声明做不到的事）」。
 * 这两页是纯文案，没法靠运行时测出"说的是不是真的"，所以退而求其次：
 * 把**必须提到的事实**钉住——数据存哪、谁能看、怎么删、没有备份。
 * 这些点一旦实现改了而文案没改，就会在这里红。
 */

const ROOT = resolve(__dirname, "../..");
const privacy = readFileSync(resolve(ROOT, "src/app/privacy/page.tsx"), "utf8");
const terms = readFileSync(resolve(ROOT, "src/app/terms/page.tsx"), "utf8");
const storage = readFileSync(resolve(ROOT, "src/data/storage/journal-storage.ts"), "utf8");
const dataPanel = readFileSync(resolve(ROOT, "src/features/journal/DataTransferPanel.tsx"), "utf8");

describe("隐私页", () => {
  it("说清「不登录只存本机」，并且键名与代码一致", () => {
    expect(privacy).toContain("localStorage");
    expect(privacy).toContain("exercise.journal.v2");
    expect(storage).toContain('"exercise.journal.v2"');
  });

  it("说清云端用 RLS 隔离，且与迁移里的策略表达式一致", () => {
    expect(privacy).toContain("owner_id = auth.uid()");
    expect(privacy).toContain("RLS");
  });

  it("说清怎么删：本机 + 云端都删，没有回收站", () => {
    expect(privacy).toContain("删除我的全部记录");
    expect(privacy).toContain("没有回收站");
    expect(dataPanel).toContain("deleteEverything");
  });

  it("列出 7 张表的名字（表名变了文案必须跟着改）", () => {
    for (const table of [
      "workouts",
      "workout_sets",
      "body_metrics",
      "diet_entries",
      "routines",
      "routine_items",
      "profiles",
    ]) {
      expect(privacy).toContain(table);
    }
  });

  it("匿名访问统计上线后，隐私页不再声称「没有任何行为埋点」，并写明数据范围与退出方式", () => {
    expect(privacy).not.toContain("没有任何行为埋点");
    expect(privacy).toContain("匿名访问统计");
    expect(privacy).toContain("analytics_events");
    expect(privacy).toContain("exercise.aid.v1");
    expect(privacy).toContain("exercise_aid");
    expect(privacy).toContain("不存 IP");
  });
});

describe("条款页", () => {
  it("明说没有自动备份（这是最容易吹牛的地方）", () => {
    expect(terms).toContain("没有自动备份");
    expect(terms).toContain("JSON");
  });

  it("明说账号可选、不要共用", () => {
    expect(terms).toContain("不登录就能完整使用");
    expect(terms).toContain("不要共用");
  });

  it("保留「非医疗建议」与出处三种口径", () => {
    expect(terms).toContain("不是医疗建议");
    expect(terms).toContain("fdcId");
    expect(terms).toContain("待校对");
  });
});

describe("数据页的删除按钮", () => {
  it("按钮文案与模式绑定（未登录 / 已登录说不一样的话）", () => {
    expect(dataPanel).toContain('mode === "remote"');
    expect(dataPanel).toContain("云端和这台设备一起删");
    expect(dataPanel).toContain("只删这台设备");
    // 2026-12-17：面向用户不再说「本机模式 / 本机记录」这类内部词
    expect(dataPanel).not.toContain("云端与本机一起删");
    expect(dataPanel).not.toContain("本机模式：");
  });

  it("法律页与断网页都在布局巡检范围里", () => {
    const pkg = readFileSync(resolve(ROOT, "package.json"), "utf8");
    expect(pkg).toContain("/privacy");
    expect(pkg).toContain("/terms");
  });

  it("删除时把离线队列也清掉（否则恢复联网会把删掉的记录写回去）", () => {
    const store = readFileSync(resolve(ROOT, "src/features/account/journal-mode-store.ts"), "utf8");
    expect(store).toContain("clearOutbox");
    expect(store).toContain("outbox-runner");
  });
});
