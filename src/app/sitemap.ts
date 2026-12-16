import type { MetadataRoute } from "next";
import {
  listEquipment,
  listExercises,
  listMealTemplates,
  listMuscles,
} from "@/data/repositories";
import { ROUTES } from "@/lib/routes";
import { SITE_URL } from "@/lib/site";

/**
 * sitemap（M13-3）：只收「公开可读、有真实内容」的页面。
 *
 * 不收：/journal/* 与 /login——它们是私人数据壳或入口，HTML 里没有可索引的内容；
 * 不收：/diagnostics、/offline、/auth/*——排障/兜底页，收进去只会稀释权重。
 * 不收：食物详情——`ROUTES.food()` 还在表里，但**没有对应的页面**（docs/06 §0），
 *       收进 sitemap 只会让爬虫撞 404。
 *
 * 不写 lastModified：知识库是静态 mock，没有真实的更新时间；
 * 编一个「今天」会让爬虫以为每次都在变，是假信号。
 */
const STATIC_PATHS: Array<{ path: string; priority: number }> = [
  { path: ROUTES.home, priority: 1.0 },
  { path: ROUTES.promo, priority: 0.7 },
  { path: ROUTES.about, priority: 0.6 },
  { path: ROUTES.muscles, priority: 0.8 },
  { path: ROUTES.musclesAtlas, priority: 0.7 },
  { path: ROUTES.equipment, priority: 0.8 },
  { path: ROUTES.exercises, priority: 0.8 },
  { path: ROUTES.nutrition, priority: 0.8 },
  { path: ROUTES.journal, priority: 0.6 },
  { path: ROUTES.disclaimer, priority: 0.3 },
  { path: ROUTES.privacy, priority: 0.3 },
  { path: ROUTES.terms, priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [muscles, equipment, exercises, meals] = await Promise.all([
    listMuscles(),
    listEquipment(),
    listExercises(),
    listMealTemplates(),
  ]);

  const dynamicPaths: Array<{ path: string; priority: number }> = [
    ...muscles.map((m) => ({ path: ROUTES.muscle(m.slug), priority: 0.6 })),
    ...equipment.map((e) => ({ path: ROUTES.equipmentItem(e.slug), priority: 0.6 })),
    ...exercises.map((e) => ({ path: ROUTES.exercise(e.slug), priority: 0.6 })),
    ...meals.map((m) => ({ path: ROUTES.meal(m.slug), priority: 0.5 })),
  ];

  return [...STATIC_PATHS, ...dynamicPaths].map(({ path, priority }) => ({
    url: `${SITE_URL}${path === "/" ? "" : path}`,
    changeFrequency: "weekly" as const,
    priority,
  }));
}
