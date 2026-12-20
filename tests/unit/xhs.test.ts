import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * 小红书配图与成稿（M16-2，2026-12-20「真人版」）的「别悄悄坏掉」检测：
 *   ① 15 张 3:4 配图都在 public/press/xhs-real 下，PNG 尺寸必须是 1080×1440；
 *   ② 3 份机器稿（note-0{1,2,3}c.json）标题 ≤ 20 字、正文 ≤ 1000 字、5 图 5 话题；
 *   ③ 合规红线：正文/标题/图名里不得出现外链、二维码、站外联系方式、导流词；
 *      必须有站内私信钩子 + 「纯分享」+ 医生提示；
 *   ④ 旧版素材（AI 感重的统一模板 15 张 / 柔版 10 张 / 品牌头像 / 旧脚本）已清理，防止回流误发；
 *   ⑤ 文档里对应章节与文件名真实存在。
 * 背景：docs/41-xiaohongshu.md §2.5 / §5.1；重拍：node scripts/shoot-xhs-real.mjs。
 */

const XHS_DIR = "public/press/xhs-real";
const DOC = "docs/41-xiaohongshu.md";
const COMPLIANCE = "docs/47-xhs-compliance.md";

const EXPECTED = ["01", "02", "03"].flatMap((n) =>
  [1, 2, 3, 4, 5].map((i) => `xhs-${n}-${i}.png`),
);
const NOTES = ["note-01c.json", "note-02c.json", "note-03c.json"];

const read = (p: string) => (existsSync(path.join(process.cwd(), p)) ? readFileSync(path.join(process.cwd(), p), "utf8") : "");
const doc = read(DOC);
const compliance = read(COMPLIANCE);

const pngSize = (file: string) => {
  const buf = readFileSync(file);
  // PNG 签名 8 字节；IHDR 数据块从第 16 字节起是宽、高（大端 4 字节）
  expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
};

// 站外导流 / 联系方式 / AI 残留的「按文字查」红线（配文用；图内另有像素级规则见 docs/47）
const FORBIDDEN_TEXT = [
  /https?:\/\//i,
  /www\./i,
  /exercise-journal/i,
  /二维码/,
  /扫码/,
  /微信/,
  /加我/,
  /vx|v信|VX/i,
  /\bQQ\b/,
  /1[3-9]\d{9}/,
  /链接/,
  /主页/,
];

describe("小红书配图（真人版 M16-2）：存在、尺寸与体积", () => {
  for (const name of EXPECTED) {
    it(`${name} 在 public/press/xhs-real 下且是 1080×1440 的 PNG`, () => {
      const rel = path.join(XHS_DIR, name);
      expect(existsSync(rel), `缺少配图 ${rel} —— 跑 node scripts/shoot-xhs-real.mjs`).toBe(true);
      expect(pngSize(rel)).toEqual({ width: 1080, height: 1440 });
    });
  }

  it("15 张图都不是空白图（每张 ≥ 60KB）", () => {
    const tooSmall = EXPECTED.filter((name) => statSync(path.join(XHS_DIR, name)).size < 60 * 1024);
    expect(tooSmall, `这些图太小，像是没渲染出来：${tooSmall.join(", ")}`).toEqual([]);
  });

  it("旧版 AI 感素材与旧脚本已清理，避免回流误发", () => {
    for (const gone of [
      "public/press/xhs",
      "public/press/xhs-user",
      "scripts/shoot-xhs.mjs",
      "scripts/shoot-xhs-user.mjs",
      "scripts/shoot-xhs-soft.mjs",
    ]) {
      expect(existsSync(gone), `旧素材/旧脚本还在：${gone}`).toBe(false);
    }
    expect(existsSync("scripts/shoot-xhs-real.mjs")).toBe(true);
  });
});

describe("小红书机器稿（真人版）：口径与合规红线", () => {
  for (const file of NOTES) {
    const rel = path.join(XHS_DIR, file);
    const note = JSON.parse(read(rel) || "{}") as {
      title?: string;
      content?: string;
      tags?: string[];
      images?: string[];
    };

    it(`${file} 存在且结构完整（标题 ≤ 20 字 / 正文 ≤ 1000 字 / 5 图 5 话题）`, () => {
      expect(note.title, `${file} 缺标题`).toBeTruthy();
      expect(note.content, `${file} 缺正文`).toBeTruthy();
      // 用 Array.from 按「字符」数（emoji 算 1 个），别用 .length（UTF-16 会把 emoji 算 2）
      const titleChars = Array.from(note.title!).length;
      expect(titleChars, `${file} 标题超 20 字：${note.title}`).toBeLessThanOrEqual(20);
      expect(Array.from(note.content!).length, `${file} 正文超 1000 字`).toBeLessThanOrEqual(1000);
      expect(note.tags?.length, `${file} 话题不是 5 个`).toBe(5);
      expect(note.images?.length, `${file} 配图不是 5 张`).toBe(5);
      for (const img of note.images!) {
        expect(existsSync(img), `${file} 指向的配图不存在：${img}`).toBe(true);
        expect(pngSize(img)).toEqual({ width: 1080, height: 1440 });
      }
    });

    it(`${file} 正文过合规红线：无外链/二维码/站外联系方式/导流词`, () => {
      const text = `${note.title}\n${note.content}`;
      for (const re of FORBIDDEN_TEXT) {
        expect(re.test(text), `${file} 命中红线 ${re}：${text.match(re)?.[0]}`).toBe(false);
      }
    });

    it(`${file} 必含：站内私信钩子 + 纯分享声明 + 医生提示 + 话题全部进入正文`, () => {
      const text = `${note.title}\n${note.content}`;
      expect(text, `${file} 缺站内私信钩子`).toContain("私信");
      expect(text, `${file} 缺纯分享声明`).toContain("纯分享不是广告");
      expect(text, `${file} 缺医生提示`).toMatch(/医生|医疗/);
      for (const tag of note.tags!) {
        expect(text, `${file} 正文缺话题 #${tag}`).toContain(`#${tag}`);
      }
    });
  }

  it("三篇都不复用同一张实拍图（15 张图一一对应 15 个不同文件名）", () => {
    const all = NOTES.flatMap((f) => (JSON.parse(read(path.join(XHS_DIR, f)) || "{}").images ?? []) as string[]);
    expect(new Set(all).size, "有配图被复用").toBe(15);
  });

  it("三篇各自只轻提一次站名（去 AI 味：不堆卖点）", () => {
    for (const f of NOTES) {
      const c = JSON.parse(read(path.join(XHS_DIR, f)) || "{}").content as string;
      expect((c.match(/EXERCISE/g) ?? []).length, `${f} 站名出现次数不是 1`).toBe(1);
    }
  });
});

describe("docs/41 与 docs/47 同步", () => {
  it("docs/41 列出了全部 15 个新配图文件名", () => {
    const missing = EXPECTED.filter((name) => !doc.includes(name));
    expect(missing, `docs/41 漏了这些配图：${missing.join(", ")}`).toEqual([]);
  });

  it("docs/41 有真人版章节与三份机器稿，且标注了 2026-12-20 AI 封禁后的重做", () => {
    expect(doc).toContain("真人版");
    expect(doc).toContain("2026-12-20");
    for (const f of NOTES) expect(doc, `docs/41 没写 ${f}`).toContain(f);
  });

  it("docs/47 记录了 AI 检测封禁事件与重做预防", () => {
    expect(compliance).toContain("AI");
    expect(compliance).toContain("2026-12-20");
    expect(compliance).toContain("申诉");
  });
});
