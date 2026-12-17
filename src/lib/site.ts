/**
 * 站点级常量：名字、一句话介绍、对外地址（M12-4）。
 *
 * 地址默认指向自定义域名 `https://www.exercise-journal.com`（2026-12-17 起，根域 308 → www）。
 * 旧的 `exercise-journal.vercel.app` 仍可访问（Vercel 双域并存），只是不再作为 canonical。
 * 若将来换域名，只改 NEXT_PUBLIC_SITE_URL 环境变量或这里的默认值，分享卡与 sitemap 一起生效。
 * 不允许在别处硬写域名——分享卡、sitemap、robots 都从这里取。
 */
export const SITE_NAME = "EXERCISE";

export const SITE_TITLE = "EXERCISE · 健身知识库";

export const SITE_DESCRIPTION =
  "先读懂身体，再动。给健身新手的「先查后练」工具：440 条知识条目、60 块肌肉 3D 图谱、免注册就能记的训练日志。";

/** 对外地址（不带结尾斜杠）。测试里会断言它没有尾斜杠。 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.exercise-journal.com"
).replace(/\/+$/, "");
