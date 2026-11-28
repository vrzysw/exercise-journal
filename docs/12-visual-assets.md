# 12. 视觉资产：自绘 SVG（M1-5）

> 这一篇回答一个问题：**为什么站里没有任何图片文件，却处处有图标？**
> 答案：三个组件、全部内联 SVG、服务端渲染、零外部请求、零客户端 JS。

---

## 1. 为什么自己画，而不是找图或装库

| 方案 | 为什么否掉 |
|---|---|
| 找解剖插画 / 免费图库 | 授权复杂（Gray's 早已进入公共领域，但**具体版本的插图**未必）、体积大、而且"画得像教材"会让人以为它精确 |
| iconfont / 图标库（lucide 等） | 器械形态、食物分类这种领域图标库没有；装了也只是拿来当"垫子"占位 |
| 图表库（recharts 等） | 首屏 JS 立刻 +几十 kB，M1-5 的验收线是 **+5 kB 以内** |
| 让用户上传 / 外部 URL | 违背"内容可追溯"和"离线可用"两条前提 |

所以走的是最笨但最干净的一条：**几何形状 + 设计 token 上色，画在该画的地方**。

## 2. 三个组件

目录：`src/components/atlas/`

| 文件 | 画什么 | viewBox | 关键 props |
|---|---|---|---|
| `MuscleMap.tsx` + `muscle-map.data.ts` | 正面 + 背面两具人体轮廓，按肌群/体区高亮 | `0 0 240 212` | `group?` `region?` `size?` `decorative?` |
| `EquipmentGlyph.tsx` | 13 种 `EquipmentForm`（杠铃、哑铃、壶铃、架、绳索、片式、配重片选、卧推凳、弹力带、有氧机、跳箱、垫子、配件） | `0 0 48 36` | `form` `size?` `decorative?` |
| `FoodGlyph.tsx` | 7 类 `FoodCategory`（蛋白、碳水、脂肪、蔬菜、水果、乳品、补剂） | `0 0 40 40` | `category` `size?` `decorative?` |

`index.ts` 统一导出，页面只从 `@/components/atlas` 取。

**为什么是几何示意**：`MuscleMap` 的文件头注释写得很直白——解剖插画的"精确"是假的，画得越像越容易被当成教材。这里只需要回答"这块肌肉大致在身体的哪一片"，用色块就够了。所以详情页的说明句是「示意图：只表示位置，不表示肌肉形态」，卡片上根本不解释（卡片只有 54px，解释是噪音）。

## 3. 为什么把几何数据抽成 `muscle-map.data.ts`

一开始想直接单测渲染 `MuscleMap.tsx`，用 `react-dom/server` 的 `renderToStaticMarkup` 断言 `<title>` 和 `data-active`。**撞墙了**：

```
Error: Failed to parse source for import analysis because the content contains
invalid JS syntax. If you use tsconfig.json, make sure to not set jsx to preserve.
  File: src/components/atlas/MuscleMap.tsx:123:45
```

原因是 `tsconfig.json` 的 `jsx: "preserve"`（Next 需要它），而 vitest 5 用 **oxc** 而不是 esbuild——在 `vitest.config.mts` 里写 `esbuild: { jsx: "automatic" }` 会被忽略并告警：

```
Both esbuild and oxc options were set. oxc options will be used and esbuild options will be ignored.
```

于是分工改成：

- **数据层**：`muscle-map.data.ts`（纯 `.ts`，无 JSX）——八肌群/四体区的映射、部件坐标、`isPartActive()`。单测直接 import 它，锁死"每个肌群都有部件、四个体区都点得亮、部件不画到画布外、正面在左背面在右"。
- **渲染层**：`.tsx` 组件——画得对不对由 Playwright 看真页面（`tests/e2e/atlas.spec.ts`）：`role="img"`、`<title>`、`data-highlight`、装饰图 `aria-hidden`、零图片请求。

这条分工写进了 `vitest.config.mts` 的注释里，防止下一个人再撞同一面墙。

## 4. 语义与无障碍：什么时候让读屏念，什么时候闭嘴

| 场景 | 标记 | 理由 |
|---|---|---|
| 详情页大图（肌肉/器械） | `role="img"` + `<title>` + `aria-label` | 它承载信息："这块肌肉在上肢的哪一片" |
| 列表卡片里的小图标 | `aria-hidden="true"` + `focusable="false"` | 纯装饰。60 张卡片每张念一遍"人体肌群示意图"是灾难 |
| 餐食条目里的小图标 | 同上 | 旁边的文字已经说了是什么食物 |

`<title>` 的文案带结论，不是干巴巴的名字：肌肉图是「人体肌群示意图：高亮胸部」，器械图带中文形态名（如「绳索类器械」），食物图带分类名（如「蛋白类」）。

## 5. 颜色：只用设计 token，不自造色值

高亮：`fill="rgb(var(--accent) / 0.22)"` + `stroke="rgb(var(--accent))"`；
未高亮：`stroke="rgb(var(--line-strong))"`，`fill="transparent"`。

对比度不是肉眼估的，是**单测从 `globals.css` 里读 token 现算**（`tests/unit/atlas.test.ts` 最后一组）：

| 组合 | 实测 | 线 |
|---|---|---|
| `--accent` (255 90 31) / `--bg` (11 11 12) | **6.31 : 1** | 验收线 ≥ 3:1 |
| `--muted` (154 154 162) / `--surface` (21 21 23) | **6.53 : 1** | 正文线 ≥ 4.5:1 |

好处是改配色时这条测试会跟着动，不用手动同步一份色值表。

**文字色一律用实色，层次靠字号/字重/间距**（M4-3 用 axe 换来的教训）：`text-muted/50` 在近黑底上
只有 2.44:1、`text-accent/80` 4.32:1，都过不了 AA；一次扫描 7 页全是 `color-contrast` 红。
现在 `src/` 里不再有带透明度的文字色（`border-*/bg-*` 照旧可以有——装饰线不需要 4.5:1）。
详见 [docs/18-a11y.md](18-a11y.md)。

**不要凭空写一个不存在的 token**（M2-5 踩过的坑）：`text-[rgb(var(--danger))]` 在 token 没定义时
不会报错，浏览器把颜色解析成无效值 → 字变成透明/继承色，等于「字消失」。所以 M2-5 加
`--danger: 255 107 107`（错误块、危险按钮）与 `--warn: 255 196 87`（提醒）时，是**先加 token 再用**，
并且把 `/journal/data` 上的两个新按钮一起纳入 `tests/e2e/contrast.spec.ts` 的守门（第 4 条）。

## 6. 接在哪儿

| 位置 | 用法 |
|---|---|
| `src/features/muscles/MuscleCard.tsx` | 标题后 54px 装饰图（`region` 来自该肌肉） |
| `src/app/muscles/[slug]/page.tsx` | header 右侧 150px 图 + 说明句「示意图：只表示位置，不表示肌肉形态」 |
| `src/features/equipment/EquipmentCard.tsx` | 46px 装饰图标（按 `form`） |
| `src/app/equipment/[slug]/page.tsx` | header 右侧 120px 图标 + 形态名 |
| `src/features/nutrition/FoodCard.tsx` | 30px 装饰图标（按 `category`） |
| `src/app/nutrition/meals/[slug]/page.tsx` | 每项食材前 22px 图标 |

## 7. 验收证据

> **测试钩子约定（M2-2 起）**：给 e2e 用的稳定锚点一律用 `data-*` 属性
> （`data-atlas`、`data-trend-window`、`data-day-total` …），**不许为了测试给元素加 `id`**。
> 理由：`id` 是全局命名空间，加一个就得管唯一性；`data-*` 只影响它自己，
> 而且删掉测试时不会在页面里留下没人用的锚点。属性名用「模块-含义」的 kebab 写法，值只放机器可读的内容。

| 项 | 结果 |
|---|---|
| `tests/unit/atlas.test.ts` | **11 条**：八肌群各有部件；四体区映射可点亮；`isPartActive` 的优先级；部件 id 不重且全在 canvas 内；正面在左背面在右不重叠；中文标签齐全；三个组件都没有 `"use client"`；无 `<img>` / 外链 / `data:image`；13 种器械 + 7 类食物都画了；两条对比度 |
| `tests/e2e/atlas.spec.ts` | **5 条**：肌肉详情页大图 `role="img"` + `<title>` 含「胸部」+ `data-highlight="chest"` + 胸部亮/大腿不亮；列表卡片小图 `aria-hidden` 且无 `role`；器械详情/列表图存在且带形态；营养页与餐食页有食物图标；五个页面 **0 个 `<img>`、0 个内容图片请求**（站点图标 `icon.svg` 是标签页图标，单独排除并在注释里写明） |
| 首屏 JS | `/` 首屏 **106 kB**，与基线 `315fac2`（同一台机器、同一次构建）**完全一致 → 增幅 0 kB**（验收线 < 5 kB）；全站静态 JS 里搜 `data-atlas` 命中 **0** 处，证明 SVG 全部服务端渲染、一个字节都没进客户端包 |
| 无外部图片 | 五个页面 0 个 `<img>`、0 个内容图片请求 |
| `npm run audit:layout` | 12 路由 × 3 视口（390/768/1440）**36/36 无横向溢出** |
| `npm run audit:links` | 254 条内部链接、死链 0、控制台错误 0 |

## 8. 红验证（证明这些测试真的会红）

| 破坏方式 | 结果 |
|---|---|
| 从 `FRONT_PARTS` 删掉胸部那一格 | `tests/unit/atlas.test.ts` **红**：`肌群 chest（胸部）没有任何部件` + `isPartActive` 那条连带失败（exit 1） |
| 让装饰模式也挂 `role="img"` | `tests/e2e/atlas.spec.ts` **红**：「卡片里的小图是纯装饰」那条 `expect(locator).toBeAttached()` 失败（列表页再也找不到 `aria-hidden` 的图） |
| 两者还原后 | 11 + 5 全绿 |

## 9. 已知限制（写在前面，避免被当成能力）

1. **不是解剖图**。只有 8 个肌群色块，没有 60 块肌肉的精细位置；要看具体肌肉的位置，请去详情页读 origin/insertion。
2. **高亮按肌群，不按单块肌肉**。`pectoralis-minor` 与 `pectoralis-major` 亮的是同一块"胸"。
3. **体区映射是人工约定，不是解剖学结论**。`head-neck → [shoulder]` 因为域里没有"颈"这一组；改映射请同时改 `REGION_GROUPS` 的注释。
4. **器械图标画的是"形态"不是"这一台机器"**。`e-leg-extension-machine` 与 `e-leg-curl-machine` 都是 `plate-loaded`，图标相同。
5. **没有用 `<use>` / 雪碧图**：每张卡片都是独立的内联 SVG，HTML 体积略大（肌肉列表 60 张卡片约多出 12 KB gzip 前的标记），换来的是零请求、零 JS、SSR 直出。

## 10. 截图复核抓到的一个真 bug（2026-11-25）

M1-5 收工后在 390 / 768 / 1440 三档截图上做人工复核，`/journal/new` 右上角那颗「+ 记一笔」渲染成一个**纯橙色方块，四个字看不见**。

- 根因不是 SVG，是 Tailwind 的类冲突：`src/features/journal/JournalTabs.tsx` 旧写法把 `text-accent` 放在基类里，激活时再叠一个 `text-[rgb(var(--accent-ink))]`。两个工具类作用同一属性，**谁赢取决于编译后 CSS 的顺序，而不是 class 书写顺序** —— 实测 `text-accent` 赢，于是「橙底 + 橙字」。
- 修法：两种状态各自写全，不留任何同属性冲突（激活态 `border-accent bg-accent text-[rgb(var(--accent-ink))]`，非激活态 `border-accent/50 text-accent hover:bg-accent hover:text-[rgb(var(--accent-ink))]`）。
- 守门：新增 `tests/e2e/contrast.spec.ts`（3 条），在真浏览器里量 `computedStyle` 的 `color` 与 `backgroundColor`，断言**不相等且对比度 ≥3:1**。红验证：把类名改回旧写法 → 报 `文字色与底色相同（rgb(255, 90, 31) / rgb(255, 90, 31)）——字会消失`，1 failed；还原后 3 passed。
- 教训（写进流程）：**单测读源码字符串看不出这类问题**，颜色/布局这类"要眼睛看"的缺陷必须靠截图 + 计算样式的 e2e；`audit:layout` 只查横向溢出，不查"字是不是消失了"。
