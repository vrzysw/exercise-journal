/**
 * 通用基础类型 —— 只放跨模块的原子概念。
 * 铁律：本目录禁止 import React / Next / 任何组件。
 */

/** 实体主键：一期是 slug 派生，接后端后换成 uuid，调用方不感知 */
export type Id = string;

/** URL 片段，唯一且稳定，改名不改 slug */
export type Slug = string;

/** 日历日期，YYYY-MM-DD，不带时区 */
export type IsoDate = string;

/** 时间戳，ISO 8601 带时区 */
export type IsoDateTime = string;

/** 数据出处。原型期允许 "示例值"，但必须显式，不许留空假装权威 */
export interface SourceRef {
  /** 人类可读来源，如《Gray's Anatomy》第 42 版 / 中国食物成分表 */
  label: string;
  url?: string;
}

/**
 * 数据可信度标记。
 * 未经校对的专业字段一律 verified=false，页面显示"待校对"而不是猜一个值填上。
 */
export interface Provenance {
  verified: boolean;
  sourceRef?: SourceRef;
  /** 校对备注：差在哪、为什么没填 */
  note?: string;
}

export interface AuditMeta {
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export type Difficulty = "beginner" | "intermediate" | "advanced";

/**
 * 难度标签只有一份，器械与动作共用。
 * 之前它在 3 个文件里各写一遍，改文案要改 3 处——这种重复迟早会漏。
 */
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "入门",
  intermediate: "进阶",
  advanced: "高阶",
};
