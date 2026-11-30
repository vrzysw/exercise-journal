# 训练进度（M4-6）

> 一句话：把同一个动作的各次训练并排算，回答「我到底有没有在进步」——用你自己记的组次，
> 不用任何估算的体感、心率或算法替身。

代码位置：

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 域（纯函数） | `src/domain/progress.ts` | 容量 / 1RM 估算 / 单动作历史 / 个人纪录 / 全动作汇总 |
| 视图（客户端岛） | `src/features/journal/ExerciseRecords.tsx` | 动作详情页的「你的记录」区块 |
| 视图（客户端岛） | `src/features/journal/ProgressPanel.tsx` | `/journal/progress` 页的汇总表与 12 周柱图 |
| 路由 | `src/app/journal/progress/page.tsx` | 服务端壳 + 把动作名表（id/slug/nameZh）当纯数据传下去 |
| 懒加载壳 | `src/features/journal/ExerciseRecordsLazy.tsx` | 动作详情页用 `dynamic(..., { ssr: false })` 挂载 |

## 1 口径（先定三条，再写代码）

这三条不是实现细节，是这个页面的全部诚实性来源。写在 `src/domain/progress.ts` 的注释里，也写在这里。

1. **容量 = 重量 × 次数**，自重动作（`weightKg === 0`）容量恒为 0。
   所以「引体向上做了 22 次，累计容量 0」不是漏算——是没有重量可乘。页面上直接写成 `—`
   并在脚注里解释，不制造一个假数字。
2. **次数 ≤ 0 的组整组丢弃**。填 0 次多半是「还没做，先加一行」，把它算进「组数」会让
   统计虚高，画进折线会在底部砸出一个假谷底。
3. **并列纪录取更早那天**。`>` 才替换、`===` 保留先到的——因为「个人纪录」这个说法的
   隐含语义就是「第一次做到的那天」。同理 1RM 也不先四舍五入：`82.5 kg × 6 次 = 99.00`
   与 `85 kg × 5 次 = 99.17` 若都舍成 `99.0` 会被判成并列，记录就归到更早、实际更轻的那次。

## 2 域函数

```
setVolume(weightKg, reps): number
estimateOneRm(weightKg, reps): number | null   // Epley：w × (1 + reps/30)
buildExerciseHistory(workouts, exerciseId): ExerciseSession[]
computePersonalRecords(history): PersonalRecords
listTrainedExercises(workouts): TrainedExercise[]
sortSessions(history): ExerciseSession[]        // 升序：date → createdAt → workoutId
isCountableSet(set): boolean
countableSets(workout) / countableSetsOfAll(workouts)
```

几条实现上的硬规矩（都是复查逼出来的）：

- **1RM 不做四舍五入**：域层留原始值，显示层一次成型。理由见口径第 3 条。
- **`computePersonalRecords()` 自己排序**：`sortSessions([...history])` 之后才扫，
  不依赖调用方传进来的顺序——调用方忘了排序不该让纪录算错。
- **`createdAt` 用 `Date.parse` 比较**：字典序在 `+08:00` 与 `Z` 混排时会排反
  （`09:00+08:00` 其实是 `01:00Z`，比 `03:00Z` 早），解析失败才退回字符串比较。
- **`isCountableSet()` 做类型与值域校验**：`reps` 必须正整数、`weightKg` 必须有限非负数。
  脏数据（`NaN`、`null`、`2.5 次`）整组丢掉，而不是当成 0 kg 的自重组混进容量。
- **示例数据（`demo-` 前缀）在域层就剔掉**：`buildExerciseHistory` 与 `listTrainedExercises`
  内部 `if (isDemoId(workout.id)) continue`。这条口径不能分散在三个视图里各写一遍。
- **容量不做双重舍入**：域层不给精度，`formatNumber()` 在显示层一次性成型。

## 3 动作详情页的「你的记录」

- 只在真记过的时候出现内容；空态分两支：「还没记过这个动作」与「示例训练里出现过 N 次，
  但那是示例数据」——措辞不同，因为前者要促进行动、后者要解释屏幕上为什么明明有数据。
- 4 张纪录卡：最大重量（附「× 3 次」说明那次做了几下）、最佳单组容量、单组最多次数、
  1RM 估算。**全自重时**第一张退化成「单组最多次数」，同时隐藏 best-set 与重复的 max-reps
  卡——不留 0 kg 的假纪录。
- 走势：最近 12 次。有负重时只画 `topSetKg > 0` 的场次（混合动作里自重那几次的 0 会在
  底部砸出假谷底）；只有一个点时退化成单点 + 文字说明。
- 1RM 卡的 sub 文案分三种：有值 → 日期 +「公式估算」；有负重但没有值 →「这几次都超出
  1–12 次区间」；全自重 →「自重动作没有重量可估」。

### 性能：为什么走 `dynamic({ ssr: false })`

直接静态 import 把 `/exercises/[slug]` 的首屏 JS 从 ~76 kB 顶到 **176 kB**（120 个动作详情页
共用同一份 chunk）。拆成动态 chunk 后回到 **108 kB**，路由自身 1.58 kB。
代价是首屏出现一个 `data-exercise-records-loading` 骨架——值当。

## 4 `/journal/progress`

- `<table data-progress-table>`：`caption` + `th scope="col"` + `th scope="row"`，六列
  （动作 / 最近一次 / 练了几次 / 最大重量 / 单组最多次数 / 累计容量）。
  为什么写「练了几次」而不写「次数」：后者会被读成「做了多少下」。
- **六列在任何宽度都保留**，窄屏靠容器横向滚动（容器 `tabIndex={0}` + `role="group"` +
  `aria-label`，键盘用户也能滚进去），并在 `sm` 以下给一句「这张表有 6 列，左右滑动看全」。
  早期版本按宽度 `hidden` 掉两列，读屏在手机上就拿不到那几个读数了。
- 12 周柱图：`countRecentWeeks(workouts, 12)`，周一起算，**不落盘**（派生永远是对的、
  缓存字段会撒谎——和「今日状态」同一条理由：删一条记录不同步更新就会对不上）。
  空周的柱子画 3px 灰条而不是 0 高，否则「12 周」这个框就消失了。
  比例尺 `scale = Math.max(1, peak)` 只为防除零，**图注说真话**：`共 0 次` 时不写「最多一周 N 次」。
- 加载中 `StatStrip` 全部显示 `—`。先报 0 再跳变，会被当成「我的数据没了」。

## 5 测试

- 单测 `tests/unit/progress.test.ts` **26 条**：容量与 1RM 边界、只取目标动作、丢 0 次组、
  整次无有效组则不进历史、日期与同日 `createdAt` 排序、单练汇总、自重动作、空历史全 `null`、
  最大重量记那次次数、最佳单组容量可能来自更轻的一组、并列取更早、累计量、全自重只有次数纪录、
  「练了几次」按训练条数而非组数、倒序、空输入；复查补测 6 条（倒序输入仍取更早、
  同日按真实时刻排、`NaN`/`null` 重量与小数次数整组丢弃、1RM 用原始值比较、`demo-` 在域层被剔、
  不做双重舍入）。
- e2e `tests/e2e/progress.spec.ts` **5 条**：示例剔除（200 kg 不许出现）、纪录数值与手算一致、
  空态不编数、390 无横向溢出且六列可读、容器可滚且可聚焦。
  种子直接写 `localStorage["exercise.journal.v2"]`（`page.addInitScript`），比点 UI 记三次快得多。
  **日期一律「今天往前推 N 天」**——12 周窗口是活的，写死 `2026-11-03` 会在窗口滑过后天然失败。
- 守门：`tests/e2e/contrast.spec.ts` 第 6 条量进度页空态文案与激活标签的对比度；
  `tests/e2e/a11y.spec.ts` 把 `/journal/progress` 纳入 axe 扫描；
  `scripts/audit-links.mjs`、`scripts/shoot.mjs` 都登记了这个路由。

## 6 踩过的坑

1. **SVG 固定高度 + viewBox**：`className="h-[96px] w-full"` 配 `viewBox="0 0 640 96"`，
   在 1140px 容器里触发默认 `preserveAspectRatio="meet"` → 内容按 1:1 居中，
   折线只占中间 640px，看着像画歪了。改成 `block w-full`，高度由比例算。
2. **对比度测量函数把半透明底当成实色**：激活标签是 `color: 橙` + `background: rgba(橙, 0.08)`，
   旧 `measure()` 只取 `backgroundColor` 的 RGB 当底色，于是文字色与底色算成同一个颜色，
   对比度 1.00:1。修法：解析 alpha，从元素往上叠所有背景层合成到底色 `rgb(11,11,12)`。
3. **`min-w-[560px]` 与隐藏列叠加**：手机上既藏列又保 `min-width`，结果藏掉的不是列而是
   后两列的**可见机会**——表格被推出容器。要么全留+滚动，要么真删列，不能两样都做。
4. **「示例数据」计数被域层过滤反噬**：域层剔了 `demo-`，组件又拿
   `buildExerciseHistory(demoOnly)` 去数示例条数 → 恒为 0，空态措辞永远走错分支。
   示例次数要单独数（`w.sets.some(s => s.exerciseId === id && s.reps > 0)`）。

## 7 不做的事（进了 `docs/17` 挂账）

- **个人纪录提醒**（「你破纪录了！」）：需要一个稳定的「上一次最好成绩」快照，
  否则撤销一条训练会让提示闪烁。（M4-13 已做「这次是不是新纪录」的标记，见 [docs/25](25-increments.md)。）
- **未来日期**：界面允许填未来日期（排计划），进度统计目前照算（计入）。是否要把未来日期的
  场次从「已训练」里剔掉，口径未定。（M4-13 已定成「不计入 + 页脚说明」，见 docs/25。）

## 8 相对力量（M4-15，`docs/17` #32）

一句话：**「卧推 85 kg 和深蹲 120 kg 谁更强」用绝对重量答不了**，可比的只有相对自己的体重。

```
倍数 = 单组最大重量 ÷ 体重
```

两条口径写死在 `src/domain/progress.ts`（`listRelativeStrength` / `bodyWeightOn`）：

1. **用哪天的体重**：取「那次训练当天或之前最近的一条」。同一天有记录就用当天的；
   没有就往前找，**绝不取后面的**——那是把未来信息泄漏到过去。
2. **过期就不算**：那条体重距训练超过 **30 天**（`BODY_WEIGHT_STALE_DAYS`），倍数判成 `null`，
   而不是硬除。体重一周记一次、训练每次都记，两个频率差一个量级；
   拿三个月前的体重除今天的力量是**假精确**。

算不出的行**保留**，并写明原因（`missingReason`）：

| 取值 | 界面上写 |
| --- | --- |
| `bodyweight-exercise` | 自重动作，没有重量可除 |
| `no-body-weight` | 这次训练之前没有体重记录 |
| `stale-body-weight` | 体重是 X 月 X 日的，隔了 N 天 |

为什么不筛掉：**「比不了」本身是信息**。筛掉会让用户以为这个动作没练过。

排序：能比的按倍数倒序在前，算不出的按 action id 稳定在后。

读数（2026-12-01）：`tests/unit/progress-relative.test.ts` 9 条、
`tests/e2e/relative-strength.spec.ts` 2 条（有效倍数 1.25×、过期行显示「隔了」、自重行、无体重行）。
红验证 `.cache/m4-15-red.mjs`：把取体重改成「取训练之后的」→ 单测 5 failed / e2e 1 failed；
把过期判据 `> 30` 改 `>= 30` → 单测红。破坏点均能过 `tsc` + `eslint`。
