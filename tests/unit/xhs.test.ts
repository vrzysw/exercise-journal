import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * 小红书配图与成稿（M16-2）的「别悄悄坏掉」检测：
 *   ① 15 张 3:4 配图都在 public/press/xhs 下，PNG 尺寸必须是 1080×1440；
 *   ② 15 张图与 docs/41 的清单一一对应 —— 改名/删图/换脚本，测试先响；
 *   ③ 不是空白图：体积 ≥ 60KB（纯色/空白卡片只有几 KB）；
 *   ④ 三篇成稿的 UTM 链接与「非医疗建议」在文档里真的在（M16 红线：每篇带链接、永远在场）。
 * 背景：docs/41-xiaohongshu.md；重拍：node scripts/shoot-xhs.mjs。
 */

const XHS_DIR = "public/press/xhs";
const DOC = "docs/41-xiaohongshu.md";

const EXPECTED = [
  "xhs-01-1-cover.png",
  "xhs-01-2-lat-pulldown.png",
  "xhs-01-3-leg-press.png",
  "xhs-01-4-leg-curl.png",
  "xhs-01-5-end.png",
  "xhs-02-1-cover.png",
  "xhs-02-2-page.png",
  "xhs-02-3-anatomy.png",
  "xhs-02-4-actions.png",
  "xhs-02-5-end.png",
  "xhs-03-1-cover.png",
  "xhs-03-2-journal-page.png",
  "xhs-03-3-volume.png",
  "xhs-03-4-progress-page.png",
  "xhs-03-5-end.png",
];

const docPath = path.join(process.cwd(), DOC);
const doc = existsSync(docPath) ? readFileSync(docPath, "utf8") : "";

const pngSize = (file: string) => {
  const buf = readFileSync(file);
  // PNG 签名 8 字节；IHDR 数据块从第 16 字节起是宽、高（大端 4 字节）
  expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
};

describe("小红书配图（M16-2）：存在、尺寸与体积", () => {
  for (const name of EXPECTED) {
    it(`${name} 在 public/press/xhs 下且是 1080×1440 的 PNG`, () => {
      const rel = path.join(XHS_DIR, name);
      expect(existsSync(rel), `缺少配图 ${rel} —— 跑 node scripts/shoot-xhs.mjs`).toBe(true);
      expect(pngSize(rel)).toEqual({ width: 1080, height: 1440 });
    });
  }

  it("15 张图都不是空白图（每张 ≥ 60KB）", () => {
    const tooSmall = EXPECTED.filter((name) => statSync(path.join(XHS_DIR, name)).size < 60 * 1024);
    expect(tooSmall, `这些图太小，像是没渲染出来：${tooSmall.join(", ")}`).toEqual([]);
  });

  it("账号头像 avatar-1000.png 存在且是 1000×1000 的 PNG（M16-3 准备）", () => {
    const rel = path.join(XHS_DIR, "avatar-1000.png");
    expect(existsSync(rel), `缺少头像 ${rel} —— 跑 node scripts/shoot-xhs.mjs`).toBe(true);
    expect(pngSize(rel)).toEqual({ width: 1000, height: 1000 });
    expect(statSync(rel).size).toBeGreaterThanOrEqual(20 * 1024);
    expect(doc, "docs/41 没写头像文件路径").toContain("avatar-1000.png");
  });

  it("二维码素材在 public/press 下（M16-5，2026-12-17 域名切换后补）", () => {
    for (const name of ["qr-site.png", "qr-promo.png"]) {
      const rel = path.join("public/press", name);
      expect(existsSync(rel), `缺少二维码 ${rel} —— 跑 node scripts/gen-qr.mjs`).toBe(true);
      const buf = readFileSync(rel);
      expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(statSync(rel).size).toBeGreaterThanOrEqual(5 * 1024);
    }
    expect(doc, "docs/41 没写二维码文件").toContain("qr-site.png");
    expect(doc, "docs/41 没写域名切换后的 UTM 域名").toContain("www.exercise-journal.com");
  });
});

describe("docs/41 与配图一一对应", () => {
  it("文档列出了全部 15 个配图文件名", () => {
    const missing = EXPECTED.filter((name) => !doc.includes(name));
    expect(missing, `docs/41 漏了这些配图：${missing.join(", ")}`).toEqual([]);
  });

  it("三篇成稿都带 UTM 链接（xhs-01 / xhs-02 / xhs-03）", () => {
    for (const campaign of ["xhs-01", "xhs-02", "xhs-03"]) {
      const re = new RegExp(
        `utm_source=xiaohongshu&utm_medium=note&utm_campaign=${campaign}`,
        "g",
      );
      expect(doc.match(re)?.length ?? 0, `${campaign} 的 UTM 链接缺失`).toBeGreaterThan(0);
    }
  });

  it("每篇成稿都带「非医疗建议」，且文档含有红线自检", () => {
    expect(doc.match(/非医疗建议/g)?.length ?? 0).toBeGreaterThanOrEqual(6);
    expect(doc).toContain("红线自检");
    expect(doc).toContain("不编数据");
  });

  it("发布台账行与三篇笔记对应（M16-4 草案）", () => {
    for (const campaign of ["| xhs-01 |", "| xhs-02 |", "| xhs-03 |"]) {
      expect(doc, `docs/41 发布台账缺行 ${campaign}`).toContain(campaign);
    }
  });

  it("3 条 9:16 短视频脚本草稿在文档里（M16-2 验收项）", () => {
    expect(doc).toContain("9:16 短视频脚本");
    for (const label of ["视频 A", "视频 B", "视频 C"]) {
      expect(doc, `docs/41 缺短视频脚本 ${label}`).toContain(label);
    }
  });

  it("配图脚本与成稿都切到新域名，不残留旧 vercel.app 链接（2026-12-17）", () => {
    const src = readFileSync("scripts/shoot-xhs.mjs", "utf8");
    expect(src).not.toContain("exercise-journal.vercel.app");
    expect(src).toContain("www.exercise-journal.com");
    expect(src, "收尾页没接二维码生成").toContain("QRCode.toDataURL");
    // 文档里允许以「旧地址仍可访问」的口吻提到 vercel.app，但不能再有旧域链接
    expect(doc).not.toContain("https://exercise-journal.vercel.app/");
  });
});
