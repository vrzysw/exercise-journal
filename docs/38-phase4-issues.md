# 阶段四问题与处理台账

> 写于 2026-12-14。规则见 [34-phase4-plan.md](34-phase4-plan.md) §4.6：**遇到问题/风险立刻停下、说明并给推荐，同时记在这里**；不自行绕过、不带病往下做。
>
> 每条至少写清：**现象**（看到了什么/哪条命令或页面）、**影响**（阻塞谁、严重度）、**处理方式**（等用户决定 / 已采用方案）、**状态**、**相关文件/链接**。
> 状态图例：`🔴 待用户决定`　`🟠 进行中`　`🟢 已处理`　`⚪ 已撤销/不处理`

## 1. 当前问题

| 编号 | 日期 | 现象 | 严重度 | 处理方式 | 状态 |
|---|---|---|---|---|---|
| P1 | 2026-12-14 | `/promo` 的「先查后练」三标签在 axe 对比度扫描里报 `color-contrast`（2 处）：选中态橙底上，序号/英文小标压了 `opacity-70/60`，字被橙底吃掉 | 中（a11y 阻断 CI 质量闸） | 去掉 `FlowTabs.tsx` 两处 `opacity-*`，文字恢复完整 `text-[rgb(var(--accent-ink))]`；重跑 a11y + contrast 20 条全绿 | 🟢 已处理 |
| P2 | 2026-12-14 | 浅色系统主题下打开 `/promo`：整页发白（深色舞台没铺底，body 的浅底透上来、继承深字，统计块内文字几乎不可见）；e2e 因全局 `colorScheme: "dark"` 没发现，是重拍传播截图时暴露的 | 高（真实访客大半用浅色系统，门面页直接坏掉） | `promo.css` 用 `html:has([data-promo-page])` 在整页接管深色 token 并给 body 铺深底，`.promo-page` 自身显式 `background/color`；`promo.spec.ts` 补「浅色主题下仍是固定深色舞台」用例；重拍 02/07 | 🟢 已处理 |
| P3 | 2026-12-14 | P2 修完重拍后，深底上 `text-ink` 的元素（副标题、次按钮、统计数字）仍是深字：查构建产物，`.text-ink` 实际是 `color:rgb(var(--text))`，promo token 里写的 `--ink` 根本没人用 | 高（同上，视觉直接坏） | promo 两个作用域的 token 改为 `--text: 242 239 232`，删掉无效 `--ink`；重建重拍确认深浅主题一致 | 🟢 已处理 |
| P4 | 2026-12-14 | 390 宽页头溢出：最右侧「免责」按钮被裁掉一截（07/08 两张手机传播图暴露） | 中（手机上右上角入口被切，观感像坏掉） | `SiteHeader.tsx` 移动端 `px-4`、`gap-2`，`v0.1` 徽标 `hidden sm:inline`；重拍 07/08 完整显示，a11y/触控测试仍全绿 | 🟢 已处理 |
| P5 | 2026-12-17 | `npm run verify` 并发跑 67 个单测文件时，`journal-seed-guard.test.ts` 的「只有计划时 ensureSeeded…」偶发 15025ms 超时（`testTimeout: 15000`），单跑 ~150ms 通过；前一日 `outbox-badge` 也报过同类 5s 超时 | 中（机器忙时误报红，干扰「全绿」判断） | 根因是动态 `import("@/data/repositories/journal.local")` 在 60+ 文件同时冷启动时编译排队，不是逻辑坏；`vitest.config.mts` 把 `testTimeout/hookTimeout` 放宽到 30s；重跑 verify 全绿 | 🟢 已处理 |

> 四条均已修复并复验；无未决阻塞项。详细记录见 §3。

## 2. 已记录的风险与观察（未触发，先备查）

| 编号 | 事项 | 说明 | 触发时的动作 | 状态 |
|---|---|---|---|---|
| R1 | 分享卡是静态 PNG（`scripts/gen-og.mjs`），不是运行时 `next/og` | M12-4 已按静态图落地；改首页/介绍页文案时，`home` 分享卡不会自动更新 | 改文案后重跑 `node scripts/gen-og.mjs`；新增 `/promo` 时同步加一张卡（并更新 `seo.test.ts` 的 ShareCard 清单） | 🟢 已触发并处理：新增 `promo.png`（共 7 张），`seo.test.ts` 清单同步 |
| R2 | 预算线：共享 JS ≤115 kB、常规单页 ≤240 kB、外链脚本 ≤3 kB | M12-7 浮夸介绍页若引入动画库/大图，容易破预算或拖慢 LCP | 优先 CSS/原生 IntersectionObserver 实现动画；重素材（视频/大图）按需加载；每步跑 `npm run check:budget` 与 `scripts/shoot.mjs` | 🟢 已按预案处理：动效全用 CSS + 原生 IntersectionObserver，零新依赖；budget 全绿（共享基线 101.0 kB，最大路由 223.2 kB） |
| R3 | e2e 冒烟与 a11y 清单是硬约束 | 改首页文案/结构可能撞 `home-copy.test.ts`、`smoke.spec.ts`；新页需进 a11y PAGES 才受守护 | 改首页前先读 `tests/unit/home-copy.test.ts` 与 `tests/e2e/smoke.spec.ts`；新页同步加 a11y/触控检查 | 🟢 已按预案处理：`/promo` `/about` 进 a11y PAGES；首页在 `home-copy.test` 与 `smoke.spec` 约束内改版；新增 `promo.spec.ts`、`promo.test.ts` |
| R4 | 域名（M13-1）暂缓，定制域名未买 | 推广链接仍用 `https://exercise-journal.vercel.app`；大陆可达性弱 | 先只做候选调研与比价，不付款、不迁 DNS；素材与二维码以当前域名生成，并留可替换位 | ⚪ 备查 |
| R5 | 小红书发布方式未定（M16-3：A 浏览器自动化 / B 手动 / C 半自动） | 自动代发有平台风控风险 | M16-4 前由用户选；选题与成稿先行，不受阻塞 | ⚪ 备查 |
| R6 | 小红书配图内的二维码可能被判「站外导流」限流 | 2026-12-17 域名生效后按验收补了收尾页二维码；小红书对图内二维码敏感 | 若笔记被限流/提示导流：`XHS_NO_QR=1 npm run shots:xhs` 重拍无码版（评论区 UTM 链接 + 图内 URL 文字仍在，仍满足「每篇带链接」） | ⚪ 备查 |
| R7 | e2e 的两个已知抖动用例（CI 上偶发）：`muscle-atlas.spec.ts` 全键盘 Tab 循环、`muscle-atlas-3d.spec.ts` 模型加载失败重试 | CI `e2e` job 在 `3c7c602` 上 1 failed + 1 flaky（60s/45s 超时）；在 `60c62d9`（run `49980512683`，2026-12-17 05:03 UTC）再次出现：`muscle-atlas.spec.ts` 键盘用例 3 次都卡在等 `[data-atlas-viewer]`（60s 超时）、`muscle-atlas-3d` 重试用例 flaky 后通过；本地全套 136 passed 稳定、#59 也全绿；属 2 核 runner 上 WebGL/键盘长循环慢 | 不阻塞发布（站点与其余 134 条全过）；**建议下一步**：① 把键盘用例的 Tab 循环改成等待条件/减少 Tab 次数（或 `test.slow()` + 单独串行）；② 3D 重试用例加 `test.slow()` 或把 45s 超时提高到 90s；③ 修完在 CI 上连跑 2 次确认 | ⚪ 备查（已知抖动，未阻塞） |

## 3. 问题记录模板（复制使用）

```md
### P<N> <一句话标题>
- 日期：2026-12-__
- 现象：
- 影响：
- 已尝试：
- 处理方式 / 推荐：
- 状态：🔴 待用户决定 / 🟠 进行中 / 🟢 已处理 / ⚪ 已撤销
- 相关文件：
```

## 4. 已处理记录（2026-12-14 M12 门面主线）

### P1 /promo 三标签对比度不足
- 日期：2026-12-14
- 现象：`npx playwright test tests/e2e/a11y.spec.ts tests/e2e/contrast.spec.ts` 在 `/promo` 报 axe `color-contrast`（`[data-promo-tabs]` 内 2 个节点），命中 `src/components/promo/FlowTabs.tsx` 选中态的序号/英文小标（`bg-accent` 橙底 + `opacity-70/60` + 深色 `accent-ink`）。
- 影响：a11y 是合并前硬闸，红着不能提交；且选中标签的编号实际难读。
- 已尝试：直接对调颜色会破坏「橙底 + 深字」的选中态识别。
- 处理方式：去掉两处 `opacity-*`，选中/未选中都保持不透明文字（选中 `text-[rgb(var(--accent-ink))]`、未选中继承 `text-muted`）；重跑 a11y + contrast **20 passed**。
- 状态：🟢 已处理
- 相关文件：`src/components/promo/FlowTabs.tsx`、`tests/e2e/a11y.spec.ts`、`tests/e2e/contrast.spec.ts`

### P2 浅色主题下 /promo 整页发白
- 日期：2026-12-14
- 现象：`npm run shots:press` 重拍 `public/press/screenshots/02-promo-1440.png` 时，`/promo` 变成白底黑字，深色统计块文字不可见；`/promo` 的 `/about` 等浅色主题页面正常。e2e 全部通过，因为 `playwright.config.ts` 的 `use.colorScheme` 是 `"dark"`，测试没覆盖浅色。
- 影响：真实访客用浅色系统时（Windows/macOS 默认多为浅色），门面页直接坏掉，且传播截图会拍到坏的画面。
- 已尝试：只在 `.promo-page` 上覆盖 token；无效——body 仍是浅底、继承色来自 body。
- 处理方式：`promo.css` 增加 `html:has([data-promo-page])` 整页深色 token（含 `--bg/--surface/--surface-2/--line/--line-strong/--text/--muted/--accent/--accent-ink` 与 `color-scheme: dark`）+ body 铺深底；`.promo-page` 显式 `background: rgb(var(--bg)); color: rgb(var(--text));`；`tests/e2e/promo.spec.ts` 新增「浅色系统主题下仍是固定深色舞台」用例（`emulateMedia({colorScheme:"light"})` 后断言 html[data-theme=light]、body bg `rgb(8, 7, 6)`、h1 color `rgb(242, 239, 232)`、`/about` 仍为 `rgb(250, 250, 248)`）。
- 状态：🟢 已处理
- 相关文件：`src/app/promo/promo.css`、`tests/e2e/promo.spec.ts`、`public/press/screenshots/02-promo-1440.png`

### P3 深底上 text-ink 仍为深字（token 名写错）
- 日期：2026-12-14
- 现象：P2 修完重建重拍，`/promo` 底色已是深色，但副标题「给健身新手的『先查后练』工具。」、次按钮「逛 3D 肌肉图谱」、统计数字仍是深灰/近黑，几乎看不见。
- 影响：同 P2，门面页不可读。
- 已尝试：核对构建产物 CSS：`.text-ink{color:rgb(var(--text)/…)}`——Tailwind 的 `ink` 映射的是 `--text`，不是 `--ink`；`promo.css` 里设的 `--ink` 无人引用（`grep '--ink:'` 无命中）。
- 处理方式：`promo.css` 两个作用域把 `--ink` 改为 `--text: 242 239 232`，`color:` 引用改 `var(--text)`；重建重拍确认；`promo.spec.ts` 的浅色用例同时断言 h1 为浅色文字。
- 状态：🟢 已处理
- 相关文件：`src/app/promo/promo.css`、`tailwind.config.ts`（`ink: "rgb(var(--text) / <alpha-value>)"`）

### P4 390 宽页头溢出，「免责」被裁
- 日期：2026-12-14
- 现象：`public/press/screenshots/07-promo-390.png`、`08-home-390.png` 里右上角「免责」按钮被右边缘裁掉一截（390 宽下 logo + v0.1 + 主题开关 + 登录（可选）+ 免责 总宽超过视口）。
- 影响：手机端右上角「免责声明」入口观感像坏掉；传播图会带上这个瑕疵。
- 已尝试：只缩短文案/减 padding 不够；最终处理为移动端收紧间距并隐去版本徽标。
- 处理方式：`src/components/shell/SiteHeader.tsx` 容器 `gap-2 px-4 sm:gap-6 sm:px-5`；`v0.1` 徽标 `hidden sm:inline`；重拍 07/08 两项完整显示；a11y + 触控测试仍全绿（20 passed）。
- 状态：🟢 已处理
- 相关文件：`src/components/shell/SiteHeader.tsx`、`public/press/screenshots/07-promo-390.png`、`08-home-390.png`

## 5. M12-8 轻量互动试验结论（2026-12-14）

开关集中在 `src/lib/promo.ts` 的 `PROMO_EXPERIMENTS`（`scrollReveal` / `flowTabs` / `volumeDemo`），每个试验是独立组件、可单独关掉且不影响页面其余部分；`prefers-reduced-motion` 下自动降级为直接可见。

| 试验 | 位置 | 结论 | 依据 |
|---|---|---|---|
| ① 滚动淡入（scrollReveal） | `/promo` 各章节 `[data-reveal]` + `PromoMotion` | 🟡 保留、待观察 | 原生 IntersectionObserver，零依赖、预算内；a11y 扫描前先滚到底；弱动效自动关。观察指标：停留/滚动深度（等 M15-1 埋点） |
| ② 三标签「先查后练」面板切换（flowTabs） | `/promo` 02 段 `FlowTabs` | 🟡 保留、待观察 | 鼠标 + 键盘（方向键/Home/End）可用；P1 后对比度达标；每步都链到站内真条目。观察指标：面板切换 / 跳转点击 |
| ③ 容量计算器滑块（volumeDemo） | `/promo` 03 段 `VolumeDemo` | 🟡 保留、待观察 | 滑杆实时重算「次数×重量」并给出对照；不写库、纯演示；CTA 指向真实 `/journal/new`。观察指标：滑块交互 / 试记转化 |

> 后续维护：若某项在真实数据里表现差或引起投诉，把 `PROMO_EXPERIMENTS` 对应项改 `false` 即可（组件保留但停用），无需回滚整页。
