/**
 * 路由常量表 —— 页面里禁止硬写路径字符串。
 * 改路由只改这里，全局生效。
 *
 * 位置说明（第 1 步遗留问题 5.4 的结论）：ROUTES 留在 lib/，不进 domain/。
 * 理由：路由是视图层的编排，不是领域契约；domain/ 里只放数据形状。
 * 如果将来"模块清单"要变成后台可配置的数据，再把 MODULES 挪走，不影响 ROUTES。
 */
export const ROUTES = {
  home: "/",
  /** 宣传落地页（M12-7）：给新访客的一整页介绍，不替代首页，不在主导航 */
  promo: "/promo",
  /** 「关于这个网站」（M12-1）：定位、边界、数据与出处 */
  about: "/about",
  muscles: "/muscles",
  /** 肌肉 3D 图谱 / 搜索壳（M9），sitemap 与分享卡都指向它 */
  musclesAtlas: "/muscles/atlas",
  muscle: (slug: string) => `/muscles/${slug}`,
  equipment: "/equipment",
  equipmentItem: (slug: string) => `/equipment/${slug}`,
  /**
   * 动作库：四大方向之外的**附属库**，不占导航入口。
   * 单独开页而不是塞进肌肉/器械详情里展开，因为动作有自己的两条轴
   * （pattern 运动模式 / plane 运动平面），值得独立检索一次。
   */
  exercises: "/exercises",
  exercise: (slug: string) => `/exercises/${slug}`,
  nutrition: "/nutrition",
  food: (slug: string) => `/nutrition/foods/${slug}`,
  meal: (slug: string) => `/nutrition/meals/${slug}`,
  journal: "/journal",
  journalWorkout: "/journal/workout",
  journalDiet: "/journal/diet",
  journalBody: "/journal/body",
  journalNew: "/journal/new",
  journalRoutines: "/journal/routines",
  journalData: "/journal/data",
  /** 训练进度：按动作把历史记录并排比（M4-6），与按日期的列表互补 */
  journalProgress: "/journal/progress",
  /**
   * 诊断页（M5-4）：遥测读数、同步队列、导出诊断包。
   * 不放进主导航——它是排障入口，不是日常功能。
   */
  diagnostics: "/diagnostics",
  /** 登录页：邮箱魔法链接（M3-3）。没登录也能用，这里只是"要不要把记录放到云端"的入口 */
  login: "/login",
  /** Supabase 魔法链接的落点，只做换会话然后跳回去 */
  authCallback: "/auth/callback",
  routineNew: "/journal/routines/new",
  routineEdit: (id: string) => `/journal/routines/${id}/edit`,
  workoutLog: (id: string) => `/journal/workout/${id}`,
  workoutEdit: (id: string) => `/journal/workout/${id}/edit`,
  /** 从计划开练：走普通录入页，带 ?routine= 预填（不新开一条路由，返回键行为才一致） */
  workoutFromRoutine: (id: string) => `/journal/new?routine=${id}`,
  /** 按上次再练一次：同样的路由，带 ?from= 复制组次，日期归今天 */
  workoutCopy: (id: string) => `/journal/new?from=${id}`,
  disclaimer: "/disclaimer",
  /** 隐私说明：数据存哪、谁能看、怎么删（内容与实现逐条对应，改实现要同步改这页） */
  privacy: "/privacy",
  /** 使用条款：原型的边界、没有备份保证、账号规则 */
  terms: "/terms",
} as const;

export type ModuleId = "muscles" | "equipment" | "nutrition" | "journal";

export interface ModuleMeta {
  id: ModuleId;
  /** 展示序号 01–04，Bold 风格的视觉锚点 */
  index: string;
  title: string;
  titleEn: string;
  blurb: string;
  href: string;
  /** 该模块的领域主语，概览页空壳时说清楚"将来这里是什么" */
  entities: string[];
  /** 计划填充步骤，占位页显示 */
  plannedIn: string;
  /** 该模块的内容已真正落地（用于首页卡片把"步骤 N 填充"换成"已填充"） */
  filled?: boolean;
  /**
   * 每日高频入口（目前只有 journal）。
   * 信息架构上与其余三项平级，但首页视觉权重更高——每天打开的人不该多点一次。
   */
  daily?: boolean;
}

export const MODULES: ModuleMeta[] = [
  {
    id: "muscles",
    index: "01",
    title: "人体肌肉",
    titleEn: "Anatomy",
    blurb: "按身体部位与肌群查阅解剖信息：起止点、神经支配、关节功能。",
    href: ROUTES.muscles,
    entities: ["region 身体部位", "muscleGroup 肌群", "muscle 肌肉"],
    plannedIn: "步骤 3",
    filled: true,
  },
  {
    id: "equipment",
    index: "02",
    title: "健身器械",
    titleEn: "Equipment",
    blurb: "按阻力类型与目标肌群双向检索器械，含调节步骤与安全注意。",
    href: ROUTES.equipment,
    entities: ["resistanceType 阻力类型", "targetMuscleIds 目标肌群", "safetyNotes 安全注意"],
    plannedIn: "步骤 4",
    filled: true,
  },
  {
    id: "nutrition",
    index: "03",
    title: "健身用餐",
    titleEn: "Nutrition",
    blurb: "餐次时间轴、食物库与餐食组合，宏量营养素清晰可读。",
    href: ROUTES.nutrition,
    entities: ["mealSlot 餐次", "foodItem 食物", "mealTemplate 餐食组合"],
    plannedIn: "步骤 5",
    filled: true,
  },
  {
    id: "journal",
    index: "04",
    title: "健身日志",
    titleEn: "Journal",
    blurb: "训练、饮食、身体指标，记一笔就留下；登录后同步到云端。",
    href: ROUTES.journal,
    entities: ["workoutLog 训练日志", "dietLog 饮食日志", "bodyMetric 身体指标"],
    plannedIn: "步骤 6",
    daily: true,
    filled: true,
  },
];

export const getModule = (id: ModuleId): ModuleMeta =>
  MODULES.find((m) => m.id === id) as ModuleMeta;

/** 查阅型模块（肌肉 / 器械 / 用餐）：低频、可检索、只读 */
export const LIBRARY_MODULES = MODULES.filter((m) => !m.daily);

/** 日志型模块：每日高频、可写、数据属于本人 */
export const DAILY_MODULES = MODULES.filter((m) => m.daily);
