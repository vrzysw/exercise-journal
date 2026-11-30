# 07 · 健身日志模块（步骤 6）

> 本阶段范围：训练日志**可创建、可列表、可详情、可编辑、可删除（10 秒撤销）**；身体指标**可创建、可列表、可编辑、
> 可删除（10 秒撤销）+ 体重趋势图（7 / 30 / 90 天，手写 SVG）**；饮食日志可写（M2-2 起）：只能从食物库选、
> 按克数与 USDA 每 100g 现算，逐条删除可撤销。不做跨设备同步，不做多版本历史界面（`revision` 已存，只存不用）。
>
> 全程不写任何"个性化训练/营养建议"——训练内容与营养数据只作知识参考，非医疗建议。

---

## 1. 路由表

| 路由 | 文件 | 作用 |
|---|---|---|
| `/journal` | `src/app/journal/page.tsx` | 概览：示例数据提示条 + 概况条 + 最近训练 + 最新体重 |
| `/journal/workout` | `src/app/journal/workout/page.tsx` | 训练列表（含两步删除） |
| `/journal/workout/[id]` | `src/app/journal/workout/[id]/page.tsx` | 训练详情：按动作分块的组次表 + 备注 + 删除 |
| `/journal/new` | `src/app/journal/new/page.tsx` | 新建训练（表单） |
| `/journal/body` | `src/app/journal/body/page.tsx` | 身体指标：录入表单 + 历史表 |
| `/journal/diet` | `src/app/journal/diet/page.tsx` | 饮食日志（可写 + 数据来源标注） |
| `/journal/routines` | `src/app/journal/routines/page.tsx` | 训练计划列表（改 / 删 / 从这份开始练） |
| `/journal/routines/new` | `src/app/journal/routines/new/page.tsx` | 新建计划 |
| `/journal/routines/[id]/edit` | `src/app/journal/routines/[id]/edit/page.tsx` | 改计划（按需渲染） |

二级导航统一由 `src/features/journal/JournalTabs.tsx` 提供（概览 / 训练 / 饮食 / 身体 / 计划 + 「+ 记一笔」）。
四个分类共用一条底部 tab（移动端），但二级页各归各——混一页会变成"什么都放一点"的仪表盘。

---

## 2. 数据形状与存储

- 存储：`localStorage`，key `exercise.journal.v2`（M2-5 起；v1 的 key `exercise.journal.v1` 只作为迁移来源被读一次）；种子标记 key `exercise.journal.seeded`。
  - 迁移：`migrateLegacy()` 在 `readStore()` 里跑一次 —— **先写备份（`exercise.journal.v1.backup`）再解析**，顺序反了等于「先弄坏再备份」；已有 v2 不覆盖，坏 JSON 只进备份不搬，搬完删旧 key。
  - 备份保留 7 天（`BACKUP_TTL_MS`），`backupInfo()` 把 `{ exists, at, expiresAt }` 交给界面提示。
- 形状：`JournalStore { version, workouts: Record<Id, WorkoutLog>, dietEntries: Record<…>, bodyMetrics: Record<…>, routines: Record<Id, Routine> }`。
  **一律归一化 Record，不存数组**：按 id 更新是一条赋值，数组要 find + map，容易写错。
- 适配器：`src/data/storage/journal-storage.ts`
  - `readStore()` 解析失败**返回空 store 而不是抛错**（一条坏数据不该让整页白屏）；
  - key 带版本号：结构要改就换 key（M2-5：v1 → v2，带的是一次迁移而不是丢弃）；
  - 隐私模式下 `localStorage` 访问可能抛错，全部 `try/catch` 兜住。
- 种子：`src/data/mock/journal-seed.ts` 提供 3 条训练 / 3 条体重 / 3 条饮食（id 前缀 `demo-`）。
  `ensureSeeded()` 只播一次并写 `seeded=1`——**用户把示例删光是他的自由，不该被塞回来**。
- 清空：概览与列表页的「清空全部日志」= `clearJournal()`（清 key + 保留 seeded 标记）。

## 3. 组件边界

```
src/features/journal/
  index.ts              唯一出口
  JournalTabs.tsx       "use client" 二级导航
  useJournal.ts         "use client" 读取钩子（useWorkouts / useBodyMetrics / useDietEntries）
  Parts.tsx             格式化函数 + SectionTitle / Field / EmptyState / DemoBanner / StatStrip
  OverviewPanel.tsx     概览
  WorkoutListPanel.tsx  列表 + 两步删除 + 撤销条
  WorkoutDetailPanel.tsx 详情 + 两步删除 + 撤销条 + 进编辑页
  WorkoutForm.tsx       新建 / 编辑共用表单（mode 区分）
  use-undo.ts           "use client" 10 秒撤销窗口（倒计时 + 过期）
  UndoBanner.tsx        "use client" 撤销条（role="status"）
  BodyMetricPanel.tsx   身体指标表单 + 历史表
  DietLogPanel.tsx      饮食日志（可写，逐条删除 + 撤销）
  FoodPicker.tsx        食物检索 + 份量预设 + 最近用过
  RoutineForm.tsx       计划表单（新建 / 编辑共用，一个动作一行）
  RoutinesPanel.tsx     计划列表 + 改 / 删 / 从这份开始练
```

> `routines` 这一栏是 M2-4 才有的：老 store 里没有这个键，`coerce()` 读成 `{}`，
> 不报错、不需要写迁移函数——按条惰性补 `revision` 的老办法在这里同样够用。

页面（`src/app/journal/**`）只做三件事：`metadata`、`PageHeader`、把面板拼起来。
**没有一行业务逻辑在 page.tsx 里**——改交互只动 features。

## 4. 写路径与校验

仓储：`src/data/repositories/journal.ts`（全部 async，将来换 Supabase 调用方零改动）。

| 函数 | 说明 |
|---|---|
| `ensureSeeded()` | 首次访问播种子（只播一次） |
| `listWorkouts()` | 日期降序；同日按 `createdAt` 降序 |
| `getWorkoutById(id)` | 不存在返回 `null`（页面显示"这条记录不存在"） |
| `createWorkout(input)` / `updateWorkout(id, input)` / `deleteWorkout(id)` | 写 |
| `restoreWorkout(log)` | 撤销删除；返回 `"restored" / "conflict" / "failed"`（见 §4.1） |
| `listBodyMetrics()` / `createBodyMetric(input)` / `deleteBodyMetric(id)` | 写 |
| `listDietEntries()` | 读 |
| `summarizeWorkout(log)` | 派生：动作数 / 组数 / 总容量 / 最重一组 |
| `clearJournal()` | 清库 |

表单校验（`NewWorkoutForm`）：训练主题非空、至少一组、次数 > 0、重量 ≥ 0（自重填 0）、RPE 1–10。
错误用 `role="alert"` 的橙色块显示在按钮上方，不用 `alert()`。

**删除一律两次点击**（第一次变红问确认）：`window.confirm` 在移动端挡住整页且样式无法统一，
但"误删一条训练"确实会让人恼火，所以必须有一次显式确认。

### 4.1 编辑与撤销（M2-1）

- **编辑**走 `/journal/workout/[id]/edit`，与新建共用 `WorkoutForm`（`mode="create" | "edit"`）。
  保存 = **整条覆盖**：日期、主题、时长、备注、整组组次一起提交。
- **不做逐组 diff**：组次是一个整体，删掉中间一组后编号会顺延，"第 2 组改成第 3 组"这种差异
  没有用户意义，还会让提交逻辑翻倍。代价是并发编辑后写会覆盖——本版没有版本历史，页面上已写明
  「本版没有版本历史，保存就是覆盖」。
- **撤销是 10 秒内存窗口**（`UNDO_WINDOW_MS = 10_000`），不是回收站：
  刷新页面就没了，切走再回来也没了。这是刻意的——删除仍然要让人"疼"一下，
  不能变成"反正能找回来"。
- 删除**成功后才**开窗口；写失败时只报错、不切到"已删除"屏（否则界面说删了，磁盘上还在）。
- `restoreWorkout(log)` 三态：
  | 返回值 | 条件 | 界面 |
  |---|---|---|
  | `"restored"` | 同 id 不存在，或存在且内容一致 | 记录回来，详情页原地恢复 |
  | `"conflict"` | 同 id 已存在但内容不同（别的标签页改过） | 不覆盖，提示"这条已经被改过，撤销没做" |
  | `"failed"` | 浏览器不让写（配额/无痕） | 提示"撤销没成功"，记录仍不在 |
- 内容比对用 `fingerprint()` 显式列出字段压成 JSON，**`updatedAt` 与 `revision` 都不进指纹**：
  指纹只回答"内容一样吗"。反例是真实会发生的——两个标签页打开同一条记录，一个什么都没改就点了保存，
  时间戳变了、内容没变；若指纹含时间戳，撤销会被误判成冲突，用户明明只改了纸张上的折角却被拒绝恢复。
  （这一版之前注释写着"不比 updatedAt"，代码里却带着它，属于注释与实现不一致，M2-1b 一并改正。）

### 4.2 `revision`：版本历史的地基（M2-1b）

- `WorkoutLog.revision` 从 1 起，每次保存 +1；**撤销恢复的是原版本号**，不因为"又写了一次"而 +1。
- 现在**只存不用**：没有"查看历史"界面，页面上照旧写「本版没有版本历史，保存就是覆盖」。
- 为什么现在就要有：M3 接真后端时 `(id, revision)` 是天然的版本主键；
  那时才补这一列，旧数据只能一律按 1 处理，分不清"从没改过"和"改过但没记录"。
- 旧数据补齐是**惰性**的：`coerce()` 读到没有 `revision` 的记录就按 1 处理，
  不做一次性整体重写（迁移函数一旦失败，整份日志就没了；按条补齐可重复、可中断）。
- M2-3 起 `BodyMetric.revision` 沿用同一约定（`withRevision()` 现在对两类记录都生效）。

### 4.3 身体指标：编辑、校验与趋势图（M2-3）

- **编辑是整条覆盖**（与训练记录一致）：`updateBodyMetric(id, input)` → `revision + 1`，`id`/`createdAt` 不动。
- **校验在数据层**（`normalizeBodyMetricInput`），不在表单里各写一份：日期非空、体重为正、
  体脂 **0–70%**、腰围 **0–300 cm**、克数类字段取整。体脂上限是硬拦：700% 的输入能把趋势图纵轴拉成一条平线。
- **`bodyFingerprint()` 只比内容**（date / weight / waist / bodyFat / note），不比 `createdAt`、不比 `revision`：
  撤销放回去的是"这一条数据"，时间戳本来就该是原来那个。
- **趋势图的几何在 `weight-trend.data.ts`，组件只负责画**：坐标算错是"看起来对但其实错"的典型，
  放在纯函数里才能单测（14 条里 5 条是几何）。窗口 7/30/90 天，横轴真实天数等距，纵轴留 8% 余量，
  同一体重连记时给 ±0.5 kg 假区间防除 0。
- **`weightKg` 为 null 的记录不进折线**：旧数据里可能有（数据层现在拦住了），
  当 0 画会得到一个掉到底部的假谷——那比不画更误导。
- **窄屏换小画布**（`TREND_SIZE_COMPACT = 340×190`），不是把 720 宽的图缩下去：
  SVG 等比缩放会把 10px 的刻度字缩成 4px，轮廓还在、数字读不出，等于没有刻度。
  横轴在窄屏只标首尾两个日期，且首标左对齐、尾标右对齐——否则最后一个 `11/26` 会被裁成 `11/2`。

### 4.4 训练计划：模板与开练（M2-4）

- **计划是模板，训练是实例，两者不互相反写**：`Routine` 只描述目标（练什么、几组、每组几次），
  「从这份开始练」摊成组次填进录入表单；保存训练**不会**改回计划。
  理由：一次状态差的训练（少做两组）不该被记成新模板。
- **计划里不存重量**：重量取决于当天状态、器械和热身，写死一个数字只会让人照抄或忽略。
  这是 `RoutineItem` 没有 `weightKg` 字段的原因，不是漏了。
- **摊平几何在 `routineToSetDrafts()`**：按行序 × `targetSets` 展开，`reps` 取 `targetReps`，
  产出 `{ exerciseId, reps }` 两项——重量留空，表单提交前必须由人填。
- **「一个动作一行」由数据层守**（`normalizeRoutineItems`）：重复的 `exerciseId` 直接拒。
  允许重复的话，摊平顺序就变成"猜哪一行先练"，而这种猜法没有正确答案。
  同一动作要不同组次？那是两份计划或者一次临时改动，不该塞进一行两次。
- **重量不许留空的校验放在 submit**：`Number("") === 0` 会把"没填"当成"自重"静默写进记录，
  所以空字符串单独拦一次，报错指名第几组。
- **删除同样给 10 秒撤销**（复用 `useUndoWindow` + `restoreRoutine` 三态），
  与训练/饮食/身体指标一致：本地存储删掉就是删掉，不留后悔药才是真正的坑。
- **开练不新开路由**：`ROUTES.workoutFromRoutine(id)` = `/journal/new?routine=<id>`。
  新开一个 `/journal/from/<id>` 会让"返回"和浏览器历史都变成两条路径，收益却只有一个参数。

### 4.5 导出 / 导入 / 迁移（M2-5）

本地存储只有一个「清站点数据就没了」的下场，所以 M2-5 补的是**逃生通道**，不是新功能：

- **格式**：`journal.json` = `{ format: "exercise.journal", version: 2, exportedAt, counts, store }`，
  2 空格缩进 —— 人可以直接 diff，出问题时能肉眼看。
- **纯函数在 `src/data/storage/journal-transfer.ts`**：`serializeJournal()` / `parseJournalFile()` / `toCsv()`。
  这一层不碰 `localStorage` 也不碰 DOM，所以 16 条单测可以直接喂字符串，不需要假浏览器。
- **导入是「先解析、后写入」**：`parseJournalFile()` 返回 `{ ok: true, store, skipped }` 或 `{ ok: false, error }`，
  解析失败**一字节都不写**——坏文件不该把你现有的记录一起带走。
  逐条校验会跳过坏条目并说明原因（`takeAll()` 聚合成「训练记录 1 条（缺 sessionName）」），
  而不是整份拒绝：能救的救回来，救不了的列出来。
- **版本分发**：`version > JOURNAL_STORE_VERSION` 直接拒绝并提示先升级（「本版只认到 v2」），
  宁可拒绝也不丢字段地硬导；`v1` 文件缺 `routines` 就补成 `{}`，因为那是新增的可选栏。
- **CSV 是只读的另一半**：`toCsv("workouts" | "sets" | "body")`，前置 BOM + CRLF + RFC 4180 转义，
  Excel 直接开不乱码；三个 CSV 都不参与导回，避免「改个表格再导回来」这种半真半假的路径。
- **CSV 字段取舍**：`BodyMetric` 没有 `updatedAt`，所以体重 CSV 用 `createdAt, revision`；
  `volumeKg` 取整（与界面 `formatVolume` 口径一致）。

### 4.6 今日状态与 `.ics`（M2-6）

两件事都不新增存储，都是**从已有记录现算 / 现拼**：

- **今日状态（`src/features/journal/status.ts`）**：`deriveJournalStatus(logs, today)` 返回
  `lastDate / daysSince / weekCount / weekVolumeKg / totalCount`，`describeJournalStatus()` 再翻成人话
  （「今天已经练过 · 本周 1 次」「上次训练在 5 天前 · 本周 0 次」）。
  - 刻意**不存** `lastTrainedAt`：删记录、撤销、导入覆盖任何一条路径都能让它和真实数据对不上；
    派生永远是对的，缓存的字段会撒谎。
  - 「本周」从周一起算（ISO 周），`mondayOf()` 用 UTC 日历算术；`dow === 0`（周日）要回退 6 天，
    不是 0 —— 这条有专门的单测，红验证也打在这。
  - 未来日期不计入本周（`dn <= todayDn`），但计入历史总数。
- **首页那一行（`src/components/home/JournalStatusLine.tsx`）**：客户端 island，`useEffect` 里
  **`readStore()` 而不是 `listWorkouts()`** —— 后者会 `ensureSeeded()`，让首页产生写副作用。
  根节点 `data-journal-status="loading" | "ready"`，e2e 靠它等 hydration 完成。
- **`.ics`（`src/features/journal/ics.ts`）**：`buildWorkoutIcs({ id, date, sessionName, durationMin, lines })`。
  - **全天事件**：记录里只有日期没有时刻，不替用户编一个 19:00；`DTEND` 是次日（iCalendar 的 end 不含当日）。
  - `durationMin` 为 `null` 时**不写「训练时长」那行**，不编数字。
  - 手写序列化，不引库；`foldIcsLine()` 按 75 **字节**折行（中文一个字 3 字节，最容易踩），
    用 `TextEncoder`/`TextDecoder` 而不是 `Buffer` —— 这个模块会被客户端组件 import。
  - 导出的是「这一次训练」这一个事件，**不是备份**：备份走 `/journal/data` 的 `journal.json`。

## 5. 饮食日志：从只读到可写（M2-2）

上一版这一页是只读的，理由写在页面上：一条可用的饮食记录 = 食物检索 + 份量记忆 +
一餐多条目编辑 + 当日汇总，四件事凑齐才算闭环，**做一半比不做更糟**。
M2-2 把这四件事补上了，于是同一段话在这里正式改口：

| 当时的缺口 | 现在的做法 | 位置 |
|---|---|---|
| 食物检索 | 只能从库里选（200 条），按中文名/英文名搜，**不许手打食物名** | `src/features/journal/FoodPicker.tsx` |
| 份量记忆 | 50/100/150/200g 预设 + 可填任意克数；**最近 6 种吃过的排在前面** | 同上 |
| 一餐多条目 | 每条一行，独立删除，互不影响 | `src/features/journal/DietLogPanel.tsx` |
| 当日汇总 | 每个日期下方现算合计（kcal/蛋白/碳水/脂肪/纤维） | 同上 |

**仍然不做的**：按目标算"今天还差多少"。目标值取决于体重、活动量、是否训练日，
那属于复盘功能；这一版凑上去只会给出一个看起来很专业的错误数字。

三条实现上的选择：

1. **入参只有外键 + 克数**（`createDietEntry({ date, slot, foodId, grams })`），
   宏量营养素一律由 `Food` 现算。允许调用方传数字，就会出现"页面算的"和"库里算的"
   两份真值，而它们迟早不一致（100 g 鸡胸到底是 106 还是 165 kcal，全看哪份先写进去）。
2. **校验在数据层**：克数 ≤ 0、> 5000 g、食物不在库里，全部在 `createDietEntry` 里拒绝。
   表单能绕过（以后加"扫条码"之类的入口就会绕），而假克数会让当天合计变成一个查不出来的错数。
3. **删除也要两击确认 + 10 秒撤销**，与训练记录一致。删错一条早餐的代价看着小，
   但"我刚记的东西怎么没了"是丢信任最快的方式；能力不一致（训练能撤、饮食不能）本身也是缺陷。

## 6. 派生指标的语义

- 总容量 = Σ(次数 × 重量)。**自重动作重量填 0，因此不进容量**——别拿容量跨动作比"努力程度"。
- 详情页最重一组为 0 时显示「自重」，不显示「0 kg」。
- 单日体重会被水分/钠/糖原影响，波动 1–2 kg 正常；页面上写的是"看周均值比看单点有意义"，不给建议。

## 7. 已知限制

1. **编辑没有版本历史**（M2-1 / M2-3 起训练与身体指标都可编辑）：保存就是整条覆盖，没有 diff、没有"上一步"。
   撤销只覆盖删除，不覆盖编辑。`revision` 已在数据里累加（M2-1b），但没有查看历史的界面。
2. **图表只有一个**（M2-3 起）：体重趋势图（手写 SVG、7/30/90 天）。概览页仍是文本趋势；训练容量、饮食宏量都还没有图。
3. **趋势图按日历天等距**：断更那几天就是空白，不插值、不连成"平滑曲线"——插值等于替用户编数据。
   只有两点时线是「两点连线」，图上会明确写一句「别当趋势读」。
4. **横轴日期按本地时区**：一条记录的 `date` 是「你在本地日历上选的那一天」(`YYYY-MM-DD`)，
   画图和分组都用这串字面量，不做时区换算。跨时区飞行时同一条记录不会跳天——这是刻意的：
   日志记的是"你的那天"，不是 UTC 的那天。
5. **没有体脂/腰围的图**：只有体重画线。腰围点太少时画出来像噪声，宁可先只给表格。
6. **不跨设备**：localStorage 按浏览器存，换浏览器/清缓存即丢；页面上已明说。
7. **SSR 首屏是骨架**：localStorage 只有浏览器有，日志面板全部是 `"use client"` + 挂载后读取，
   因此首次渲染会有一次 `读取本地日志…` 的短暂空窗。将来接真后端应改成 Server Component 取数。
8. **计划里没有重量，也没有进阶逻辑**（M2-4）：只存目标组次，不存重量、不算"下周该加多少"。
   周期化（每周自动 +2.5 kg 之类）是训练方法论，不是一个表单字段能承担的。
9. **dev 冷编译会拉长这个空窗**：`next dev` 首次访问某路由要现编译，此时水合慢半拍，
   截图/自动化里 3 秒内可能看到空列表——生产构建无此现象。

## 8. 验收证据

> **下面是阶段一第 6 步的快照，里面的数字（25 肌肉 / 14 器械 / 32 动作 / 14 食物 / 4 餐食 / 89 条链接）
> 早已过期**。当前读数见 §8.1–§8.4；数据总量看 `npm run check:data`。

| 项目 | 结果 |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run check:data` | 肌肉 25 / 器械 14 / 动作 32 / 食物 14 / 餐食 4，无悬空引用 |
| `npm run audit:links` | 内部链接 **89 条**，死链 **0**，控制台错误 **0** |
| `npm run audit:layout` | 8 路由 × 3 视口无横向溢出（日志页每页另测 390/1440） |
| 写路径功能测试（puppeteer 真点按钮） | 新建训练 → 跳详情 → 列表可见；新建体重 → 历史表可见；两步删除 → localStorage 剩余 0 条、列表不再出现；`pageerror` 0 |
| 截图 | `.shots/step6-journal-1440.png`、`step6-workout-list-1440.png`、`step6-workout-detail-1440.png`、`step6-new-1440.png`、`step6-body-1440.png`、`step6-diet-1440.png`、`step6-workout-390.png`、`step6-new-390.png`、`step6-detail-390.png`、`step6-new-390-sets.png` |

修掉的两个真实响应式问题（都是看截图才发现的）：
- 列表条目在 390px 下 stats 把标题挤成 0 宽 → 改 `flex-col sm:flex-row`；
- 组次编辑器在 390px 下动作下拉被挤到第二列、编号孤零零占一行 → 移动端改为两列网格，编号并进标签。

### 8.1 M2-1（编辑 + 撤销）的验收读数

| 项目 | 结果 |
|---|---|
| `npm run verify`（lint + tsc + check:data + 单测） | exit 0，**100 单测 / 13 文件**（新增 `tests/unit/journal-edit.test.ts` 6 条 + `home-copy` 1 条） |
| `npx playwright test` | **15 passed / 32.1 s**（新增 `tests/e2e/journal-edit.spec.ts` 3 条：改记录 / 撤销 / 放弃撤销） |
| `npm run build` | exit 0，255 静态页；`/journal/workout/[id]/edit` 按需渲染（不预生成） |
| `npm run audit:links` | 死链 0、控制台错误 0 |
| `npm run audit:layout` | 12 路由 × 3 视口无横向溢出 |
| 红验证（`.cache/m2-1-red.mjs`） | 让 `updateWorkout` 忽略新主题 → 单测 **5 failed**；让 `restoreWorkout` 永远返回 conflict → e2e「撤销」**failed**；还原后全绿 |
| 截图 | `.shots/m2-1/edit-1440-fold.png`、`edit-390-fold.png`、`undo-1440-fold.png`、`undo-390-fold.png` |

红验证踩到的坑：第一次把撤销改成 `return "conflict";` 时，`outcome` 变成未使用变量 → `next build` 直接编译失败，
Playwright 的 webServer 起不来，测试"红"了但不是因为行为错。**故意搞坏也要能编译**，否则验证的是编译器不是行为。

### 8.2 M2-1b（版本地基 + 两处小修）的验收读数

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**104 单测 / 13 文件**（`journal-edit.test.ts` 6 → 10 条） |
| `npx playwright test` | **15 passed / 31.9 s**（编辑页新增「← 回到这条记录」，原用例不受影响） |
| `npm run build` | exit 0，255 静态页，首屏共享 103 kB（零增幅） |
| 红验证（`.cache/m2-1b-red.mjs break`） | ① `revision` 每次重置成 1 → **3 failed**（`expected 1 to be 2`）② 指纹把 `updatedAt` 算回去 → **1 failed**（`expected 'conflict' to be 'restored'`）；`restore` 后 104 全绿 |
| 新增用例 | 新建为 1 / 改两次到 3；撤销保持原版本号；缺 `revision` 的老数据读作 1 且能正常编辑；内容相同仅时间戳不同不算冲突 |

### 8.3 M2-2（饮食可写）的验收读数

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**118 单测 / 14 文件**（新增 `tests/unit/journal-diet.test.ts` 13 条 + `home-copy` 1 条） |
| `npx playwright test` | **18 passed / 34.3 s**（新增 `tests/e2e/diet.spec.ts` 3 条：记一条 + 合计 / 再记一条累加 / 两击确认 + 撤销） |
| `npm run build` | exit 0，255 静态页 |
| `npm run audit:links` / `audit:layout` | 死链 0、控制台错误 0；12 路由 × 3 视口无横向溢出 |
| 红验证（`.cache/m2-2-red.mjs break`） | ① 克数不取整 → 单测 **1 failed**（`expected 127.6 to be 128`）② 第一击不进确认态 → e2e **1 failed**（`Expected: "确认删除" / Received: "删除"`）；`restore` 后全绿 |
| 新增用例 | 记 100 g 鸡胸读回一致且 id 以 `d-` 开头 / 克数四舍五入 / 入参只有 6 个字段（不许传宏量）/ 克数 ≤0 与 >5000 拒绝 / 食物不在库里拒绝不留孤儿 / 日期为空拒绝 / 删两次第二次返回 false / 撤销幂等且 id 与 createdAt 不变 / 同 id 被改过返回 conflict / 配额满返回 failed / 100 g 鸡胸 = 106 kcal、蛋白 22.5 g |

红验证两次踩坑，都记在这里免得再犯：

1. 第一次用「删掉整块 if」做破坏，`broken` 是空串 → `restore` 时 `split("")` 命中全文 8818 次，**还原失败**。
   破坏片段必须非空，且能唯一定位。
2. 第二次改成 `if (false && …)` → ESLint `no-constant-condition` 让 `next build` 直接失败，
   验的是 lint 不是行为（与 M2-1 同一个坑）。最终用「第一次点击把 confirmId 设为 null」这种**真实可编译的错**做破坏。
3. `setConfirmId(null)` 在成功删除分支里也有一份，去掉「命中恰好 1 次」的守卫就会误伤别的分支；
   脚本现在对 `restore` 做了幂等处理（已是还原态就跳过）。

红验证第二次踩坑：`revision: 1,` 在 `createWorkout` 里也有一份，脚本一开始用全局 replace，
`restore` 时把 `createWorkout` 写成了 `(existing.revision ?? 1) + 1`（那里根本没有 `existing`），
一还原就 9 failed。改成**只在 `updateWorkout` 之后的片段里替换**、并断言片段命中恰好 1 次，才对称。
同一课：搞坏脚本本身也要先自证。

### 8.4 M2-3（身体指标编辑 + 趋势图）的验收读数

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**132 单测 / 15 文件**（新增 `tests/unit/journal-body.test.ts` 14 条） |
| `npx playwright test` | 新增 `tests/e2e/body.spec.ts` 3 条：种子 3 点 → 记一条变 4 点 / 切 7 天窗口只剩 1 点并给单点提示 / 改数值 + 删除 + 撤销 |
| 红验证（`.cache/m2-3-red.mjs break`） | ① `updateBodyMetric` 不再 +1 → 单测 **4 failed**（`expected 1 to be 2`）② 趋势窗口过滤失效 → 单测红 + e2e **`Expected: "1" / Received: "3"`**；`restore` 后 14 全绿 |
| 两个几何选择 | 横轴按**真实天数**等距（否则"隔一周记一次"和"隔一天记一次"画出来一样密）；纵轴两端各留 8% 余量（否则贴边画会让人以为掉了 20 kg） |
| NaN 防线 | 同一体重连记三次 → 给 ±0.5 kg 假区间，`yMax - yMin > 0.5` 且路径里没有 `NaN` |
| e2e 定位坑 | `Field` 的 `<label>` 把 hint 一起包了，`getByLabel(/体重/)` 实测命中 **3** 个元素 → 改用 `getByPlaceholder("77.9")` |
| 红验证新坑 | Playwright 的 `reuseExistingServer: true` 会复用**旧构建**的服务：改坏代码后 e2e 仍全绿（假绿）。红验证前必须杀掉 3100 上的 server，让它重新 `build` |
| 截图复核抓到的两处 | ① 390 下 720 宽画布等比缩到 310 宽，刻度字变成 ~4px 读不出 → 窄屏改用 `TREND_SIZE_COMPACT`（340×190）+ 只标首尾日期；② 横轴最后一个日期居中绘制被容器右边界裁成 `11/2` → 首/尾刻度分别 `text-anchor: start / end`。两处都**只有看截图才发现**，单测与 `audit:layout`（只查横向溢出）都测不到 |
| 一个工具坑 | 用 pwsh `Get-Content -Raw` + `Set-Content` 改这个含中文的组件，文件被按 GBK 读回再写出，中文全变乱码（`杩?…`）。**改中文文件只用 write/edit 工具**，pwsh 只用来跑命令 |

### 8.5 M2-3b（M2-3 的 5 条收尾）的验收读数

M2-3 报告里提了 13 条疑问，本轮落地其中 5 条，其余按结论顺延（Q6 并进 M2 收尾、Q5 留 M3、Q4 不做）。

| 项目 | 结果 |
|---|---|
| Q3 稀疏提示 | `WeightTrend` 在 `geo.count === 2` 时显示「点太少，这条线只是两点连线，别当趋势读」；三点的正常情况**不出现** |
| Q7 饮食日期 | 核查结论：**本来就没重置**（`FoodPicker` 的 `date` 只在用户改时变，保存后不动）→ 不改代码，**补一条 e2e 锁住**（选昨天、记账、断言日期仍是昨天且条落在昨天那一栏） |
| Q9 首尾差断言 | `tests/e2e/body.spec.ts` 加 `data-trend-delta="-0.5"`（种子 78.4 → 77.9） |
| Q11 时区口径 | `docs/07 §7` 新增「横轴日期按本地时区」：`date` 是本地日历日字面量，不做时区换算 |
| Q13 开发守则 | `README.md` 新增「开发守则」，前三条是这一阶段踩出来的：中文文件只用 write/edit、破坏代码也要能编译、红验证前先杀 3100 |
| `npm run verify` | exit 0，**133 单测 / 15 文件** |
| `npx playwright test` | **23 passed / 39.9 s**（新增 body 第 4 条「两点连线」与 diet 第 4 条「日期不被重置」） |
| 红验证（`.cache/m2-3b-red.mjs break`） | 把 `{geo?.count === 2 && (` 改成 `=== 99` → 两点提示用例 **1 failed / EXIT=1**；`restore` 后 23 全绿 |

### 8.6 M2-4（训练计划）的验收读数

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**144 单测 / 16 文件**（新增 `tests/unit/journal-routine.test.ts` 10 条 + `home-copy` 1 条） |
| `npx playwright test` | **25 passed**（新增 `tests/e2e/routine.spec.ts` 2 条：写计划→开练→重量留空被拦→填完保存→计划未被反写 / 改计划+删除+撤销） |
| `npm run build` | exit 0，`First Load JS shared by all 103 kB`（零增幅，新增的只是本地状态组件） |
| `npm run audit:links` | 无死链、控制台错误 0 |
| `npm run audit:layout` | 12 路由 × 3 视口无横向溢出 |
| 红验证（`.cache/m2-4-red.mjs break`） | ① 摊平组次只摊 1 行 → 单测 `expected … to have a length of 7 but got 2`，e2e `Expected: 7 / Received: 2` ② 改计划版本号不 +1 → 单测 `expected 1 to be 2`；`restore` 后 10 全绿 |
| 截图复核 | `.shots/m2-4/routine-new-{1440,390}-fold.png`、`routine-list-{1440,390}-{fold,full}.png`、`routine-start-{1440,390}-{fold,full}.png` |
| e2e 定位坑 | `getByLabel("次数")` 同时命中每组的「次数」和只读的「总容量」输入（值 `0 kg`）→ 必须 `{ exact: true }`；容量 3120 kg 显示时折成「3.1 吨」，断言要按展示文案 |
| 一个刻意的取舍 | 从计划开练时**组次行不带 label/placeholder**（只有 `aria-label="删除第 N 组"`），所以 e2e 靠 `getByLabel("重量 kg").nth(i)` 定位；给每行加可见 label 会把这个表单灌成表格，得不偿失 |

### 8.7 M2-5（导出 / 导入 / 迁移）的验收读数

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**166 单测 / 17 文件**（新增 `tests/unit/journal-transfer.test.ts` 16 条 + `journal-storage` 的 v1→v2 迁移 6 条 + `home-copy` 1 条） |
| `npx playwright test` | **28 passed**（新增 `tests/e2e/data-transfer.spec.ts` 2 条：导出→清空→导入→逐条比对 / 坏文件说清楚坏在哪且不清数据） |
| `npm run build` | exit 0，`First Load JS shared by all 103 kB`（零增幅：`journal-transfer.ts` 只被面板按需引用） |
| `npm run audit:links` | 无死链、控制台错误 0 |
| `npm run audit:layout` | 12 路由 × 3 视口无横向溢出 |
| 红验证（`.cache/m2-5-red.mjs break`） | ① 版本闸门放水（`> JOURNAL_STORE_VERSION + 1`）→ 单测 `expected true to be false`（v3 备份被接受） ② 迁移后不删旧 key → 单测 `expected '{"version":1,…' to be null`；`restore` 后 166 全绿 |
| 截图复核 | `.shots/m2-5/data-{1440,390}-{fold,full}.png` |
| e2e 最大的坑（hydration 竞态） | 整轮跑时第②条偶发 `[data-import-error]` not found，单人跑却必过：`page.goto()` 之后 SSR 的 `<input type=file>` 已能拿到，但 **React 还没 hydration，`setInputFiles` 触发的事件被静默丢弃**。修法不是加 `waitForTimeout`，而是让面板挂一个 `data-hydrated` 标记，e2e 先等它 —— 同样的问题对「页面刚打开就点按钮」也成立，所以第①条也一起等了 |
| 另一个坑（又踩一次） | 用 pwsh `Get-Content -Raw` + `Set-Content -Encoding utf8` 批量改两个测试文件里的 `exercise.journal.v1` → 中文按 GBK 读出再写回，`vitest` 报 `Unterminated string literal`。`git checkout --` 撤销后改用 `edit` 工具逐处改。**含中文的文件只用 write/edit** 这条纪律已经写进 README，这次是自己犯规 |

### 8.8 M2-6（今日状态 + .ics）的验收读数

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**190 单测 / 19 文件**（新增 `tests/unit/journal-status.test.ts` 9 条 + `tests/unit/ics.test.ts` 13 条 + `home-copy` 1 条） |
| `npx playwright test` | **31 passed / 48.0 s**（新增 `tests/e2e/status-ics.spec.ts` 2 条：首页状态从「还没有记录」到「今天已经练过 · 本周 1 次」 / 详情页下载 .ics 并逐条断言其内容） |
| `npm run build` | exit 0，`First Load JS shared by all 103 kB`（零增幅：状态行是客户端 island，ics 只在点按钮时才用到） |
| `npm run audit:links` | 无死链、控制台错误 0 |
| `npm run audit:layout` | 12 路由 × 3 视口无横向溢出 |
| 红验证（`.cache/m2-6-red.mjs break`） | ① `mondayOf` 周日不回退 6 天 ② 本周窗口只算今天 ③ `DTEND` 不推次日 → 单测 **6 failed**（`expected '2026-11-29' to be '2026-11-23'`、`expected [ … ] to contain 'DTEND;VALUE=DATE:20261125'` 等）；`restore` 自检通过后 22 全绿 |
| 截图复核 | `.shots/m2-6/journal-card-{empty,ready}-{1440,390}.png`（首页日志卡的状态行）、`detail-ics-{1440,390}-fold.png`、`home-*-{390,1440}-*.png` |
| 截图踩的坑 | 状态行在首页第 4 张 featured 卡里，三档 fold 截图都截不到 → 单独截元素；`element.screenshot()` 卡在「等元素稳定」（卡片有 hover 过渡），改成 `scrollIntoView` + `boundingBox` + `page.screenshot({ clip })`；`a[href="/journal"]` 会先命中顶部导航（390 下隐藏）→ 用 `[data-journal-status]` 的祖先 `a` |
| e2e 的坑 | .ics 会被按 75 字节折行，直接 `toContain("非医疗建议")` 会失败——断言前先按 RFC 5545 展开（`raw.replace(/\r\n[ \t]/g, "")`），折行本身另做「每物理行 ≤75 字节」的断言 |

### 8.9 M4-8（离线单条提示 + 训练列表真表格）的验收读数

两件事同批做：`docs/17` 的 #30（云端模式离线写入后，这一条到底存哪儿了）和 #25（列表改真表格）。

**#30 单条提示**（`src/features/journal/QueuedNotice.tsx`）

- 详情页（`/journal/workout/[id]`）在「总容量」条之前插一条 `QueuedNotice`（`data-queued-state`）：
  - `pending`：「这一条还没上传到云端」+「已经存进这台设备，联网后会自动补上去。本机这条记录不会丢。」；
  - `failed`：「这一条没能上传到云端」+「自动重试已经放弃了，去数据页看看原因。本机这条记录还在。」；
  - 右侧「看同步队列 →」跳到 `/journal/data`。
- 列表页每行标题后跟一个 `QueuedChip`（`data-queued-chip`，`待上传` / `未上传`）。
- 为什么不做成全局横幅：入队是**这一条**的事，全局横幅会让人以为「整站都没同步」；
  而队列里到底几条、为什么失败，数据页已经有权威答案。这一层只回答「我这条在哪儿」。

**#25 列表改真表格**（`src/features/journal/WorkoutListPanel.tsx`）

- `<table data-workout-table>` + `<caption class="sr-only">` + 7 个 `th scope="col"`
  （日期 / 训练 / 动作 / 组 / 总容量 / 时长 / 操作）；每行 `tr[data-workout-row]` 的第二列是
  `th scope="row"`（主题 + 角标 + 动作名小字），读屏能念出「哪一行是哪次训练」。
- 390 宽放不下 7 列：`<table class="min-w-[620px]">` + 外层 `overflow-x-auto`，
  容器补 `tabIndex={0}` `role="group"` `aria-label="训练记录表，内容较宽时可横向滚动"`，
  上方一行 `[data-table-hint]`「这张表有 7 列，左右滑动看全。」。
  **`min-w` 必须和 hint 一起出现**：只加 `min-w` 会让人以为「就这几列」，M4-6 的进度表踩过。

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**420 单测 / 35 文件**（新增 `tests/unit/failure-copy.test.ts` 8 条；`outbox-badge` 加 1 条） |
| `npx playwright test` | **68 passed + 1 skipped**（新增 `tests/e2e/queued-notice.spec.ts` 4 条；`outbox-failure` 加权限出口与人话断言） |
| `npm run build` | exit 0，`First Load JS shared by all 103 kB` |
| 截图复核 | `.shots/m4-8/{failed,detail,list}-{1440,390}*.png`，1440/390 `overflow=0` |
| 红验证（`.cache/m4-8-red.mjs break`） | 破坏人话规则表 / 详情页查队列 / 丢弃二次确认 → 单测 **6 failed**、e2e **5 failed**；`restore` 后全绿 |
| 红验证的坑（第二次栽） | 第一版破坏用 `&& false`（eslint `no-constant-condition`）和「把 hook 换成常量」（`no-unused-vars`），`next build` 直接失败——红的不是测试，是编译。破坏必须落在**运行期语义**上，且破坏后先过 `tsc` + `eslint` |

### 8.10 M4-9（体重历史与饮食列表铺上同一套表格）的验收读数

M4-8 只把训练列表换了真表格，体重与饮食还是 `div` / `ul`。这一轮把剩下两页补齐，
顺手把 `QueuedChip` 也铺到这两张表里（#30 的覆盖范围一次做全）。

- 体重历史（`src/features/journal/BodyMetricPanel.tsx`）：`<table data-metric-table>` + `caption.sr-only` +
  6 个 `th scope="col"`（日期 / 体重 / 腰围 / 体脂 / 备注 / 操作），行首日期改 `th scope="row"`；
  容器 `min-w-[520px]` + `tabIndex={0}` `role="group"` `aria-label="体重历史表，内容较宽时可横向滚动"` +
  `[data-table-hint]`「这张表有 6 列，左右滑动看全。」；体重数值后面跟 `QueuedChip`。
  （上一版表头最后一列是空字符串，读屏会念出一个没有名字的列——这次补成「操作」。）
- 饮食记录（`src/features/journal/DietLogPanel.tsx`）：原来的 `ul/li` 改成**每个餐段一张**
  `<table data-diet-table>`（5 列：餐次 / 食物 / 克数 / 热量·蛋白 / 操作），`caption` 带上日期
  （「11月24日 周二 的饮食记录…」），行首是食物名 `th scope="row"`（营养来源小字挂在同一个单元格里，
  不再自成一列），食物名旁 `QueuedChip`。
- 两处细节：餐次角标与克数、热量单元格都加 `whitespace-nowrap`——390 宽下不加会把「午 餐」竖着摺成两行、
  把「150 g」摺成「1 / g」，看着像数据坏了。

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**420 单测 / 35 文件**（本轮没加单测：两张表全是渲染层，语义交给 e2e） |
| `npx playwright test` | **72 passed + 1 skipped**（新增 `tests/e2e/tables.spec.ts` 4 条；`diet.spec.ts` 的行定位从 `li` 改成 `[data-diet-row]`） |
| `npm run build` | exit 0，`First Load JS shared by all 103 kB`（表格是纯服务端渲染，没多打一个包） |
| 截图复核 | `.shots/m4-9/{body,diet}-{1440,390}.png`，1440/390 `overflow=0` |
| 红验证（`.cache/m4-9-red.mjs break`） | 摘掉两处行首 `scope="row"` + 让两页的窄屏提示永远隐藏 → e2e **3 failed / 1 passed**；`restore` 后 4 passed |
| 红验证的坑（第三次栽，同一个位置） | 第一版把 `<th>` 改成 `<td>` **忘了改闭合标签** → `tsc TS17002`、Playwright 的 webServer 起不来。于是「红了」再一次证明的是编译失败。教训升级：改标签类破坏时，**要么同时改闭合标签，要么换一个不动语法的破坏点**（这次改成「摘掉 scope」——语义确实退化，语法完全合法） |
| 脚本自身的坑 | 破坏脚本是「逐条 apply、命中数≠1 就 abort」，但**已改的前几条不会回滚**；一次 abort 之后文件停在半改状态，后面的读数全部不作数。已在脚本头部写明：abort 后先 `restore`（或手工改回）再重来 |

### 8.11 M4-10（开练页就地改目标组次）的验收读数

以前从计划开练，想练 5 组而计划写的是 4 组，只能退出去改计划、再重新点「从这份开始练」——
一次临场决策要跳两个页面。这一轮把这件事放回开练页（`docs/17` #22）。

**边界写死在一句话里**：改这里只影响这一次，计划本身不动；要动计划，按「把改动存回计划」。

- 纯计算 `src/features/journal/routine-plan.ts`（`"use client"`，但没有任何 React 依赖，单测直接测）：
  · `resizeExerciseRows(sets, exerciseId, targetSets, targetReps)`：其它动作原样保留且顺序不变；
    目标动作前 N 行保留并统一改次数，多出来的**从尾部删**；不够就补在**该动作最后一行之后**，
    新行复制**最后一行**的重量 / RPE（加起来的那组通常和刚才那组一样；复制第一行在递增组时是错的）；
    该动作一行都没有时补在列表末尾、重量留空（等当场填）。
  · `clampTargetSets` / `clampTargetReps` 夹在 1–12 组、1–100 次；非有限值退回最小值（输入框清空时不该炸）。
  · `countExerciseRows` 供界面显示「下面 N 行」。
- 界面（`src/features/journal/WorkoutForm.tsx`）：计划 banner 下面多一块 `[data-plan-editor]`，
  每个动作一行 `[data-plan-row=<exerciseId>]`：`−` / 组数 / `+`（`data-plan-dec` / `data-plan-sets` / `data-plan-inc`）
  + 「每组 N 次」输入（`data-plan-reps`，`aria-label="目标次数 <动作名>"`）+「下面 N 行」。
  改目标时同时重塑组次行；`[data-plan-save]` 调 `updateRoutine(routine.id, { name, note, items })`，
  成功后 `[data-plan-saved]` 显示「已存回计划」。计划在别的标签页被删掉时 `updateRoutine` 返回 `null`，
  这里**不假装成功**，只提示「这份计划已经不在了，这次的记录不受影响」。
- 窄屏：行在 390 下改成上下两段（动作名 / 控件），不再挤成一行把「组」字挤出容器。

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**431 单测 / 36 文件**（新增 `tests/unit/routine-plan.test.ts` 11 条） |
| `npx playwright test` | **74 passed + 1 skipped**（新增 `tests/e2e/routine-inline.spec.ts` 2 条；既有 `routine.spec.ts` 2 条未动、仍绿） |
| `npm run build` | exit 0，`First Load JS shared by all` 103 kB |
| 截图复核 | `.shots/m4-10/new-{1440,390}-full.png`，1440/390 `overflow=0` |
| 红验证（`.cache/m4-10-red.mjs break`） | ① 补行复制第一行（应为最后一行）→ 单测 **2 failed**；② `resizeExerciseRows` 的组数与次数传反 → e2e `routine-inline` **2 failed**。`restore` 后 431 + 74 全绿 |
| 顺带守住的既有行为 | 「不按『存回计划』，计划就还是原来那份」单独一条 e2e——这一屏最容易写成「改目标顺手把计划也改了」 |


### 8.12 M3-5（迁移前自动备份）的验收读数

施工图原文是「迁移前**自动导出备份**」。之前这一条只做了半句：界面写着「本机这份仍然留着，可以当备份」——那是话，不是文件；真出事时（云端搬到一半被拒、用户随后清了缓存）手里什么都没有。

| 项目 | 结果 |
|---|---|
| 备份内容 | `buildMigrationBackup(store, now)`（`src/features/journal/migration-backup.ts`）：先剔 `demo-` 示例数据，再用 `serializeJournal()` 出文本，文件名 `exercise-backup-before-migrate-<本地日期>.json` |
| 触发时机 | 点「带到云端」时**先下载备份、再调 `migrate()`**；备份生成抛错就中止，不搬半截 |
| 兼容性 | 文件格式与 `/journal/data` 的 journal.json 同源，能被 `parseJournalFile()` 原样读回（单测直接往返验证） |
| 下载工具 | 提到 `src/lib/download.ts`（`downloadText()`），`DataTransferPanel` 改为复用它——两个地方各写一份，迟早有一份忘了 `revokeObjectURL` |
| 读数 | `npm run verify` **441 单测 / 37 文件**；`build` 103 kB；`data-transfer.spec.ts` 2 passed |
| 红验证 | `.cache/m3-5-red.mjs break`：① 备份不剔示例数据 ② 解析器把 `null` 当坏数据 → 单测 **4 failed**；restore 后全绿 |

**这一半挖到的真 bug（数据丢失级）**：`parseJournalFile` 原来写 `if (durationMin == null || durationMin < 0) fail`。M4 起界面把「没填时长」归一成 `null`（`normalizeDuration`），于是**所有没填时长的训练在导出→导入时会静默丢失**，而迁移走的也是这条解析（`importJournalText` → `parseJournalFile`）。现在 `null` 合法、只有负数被拒；守门是 `tests/unit/journal-transfer.test.ts` 那两条（往返仍在 / 负数仍算坏）。

教训：**同一个字段在三个地方各有一套「空值」约定**（界面 0 → 存储 null → 解析器又不认 null），任何一处改口径都要顺着链路看一遍。

仍未取到的读数：「本机 5 条 → 云端 5 条且 id 不变、再导不翻倍」需要真会话（`docs/17` #29），`docs/11` 的 M3-5 因此保持 `[~]`。
### 8.13 M3-5 的后半：云端非空这道闸

搬家走的是 `importJournalText`，它是**先清后写**——所以「带到云端」不是加法，是**替换**。真机上最常见的场景恰好最危险：手机记过一阵、换到电脑上搬家，电脑这一搬会把手机那些记录清掉，而且当场看不出来（界面上没有「云端原有 N 条」）。

| 情形 | 判定 | 界面 |
|---|---|---|
| 本机没东西 | `nothing` | 卡片不显示 |
| 云端是空的 | `empty` | 一键「带到云端」，不覆盖任何东西 |
| 云端已有 N 条 | `replace` | 红框说清「搬过去云端只剩本机这 M 条、另一台记的会没掉」+「我知道会替换，继续」→「确认替换：云端只留这 M 条」两步 |
| 读不到云端 | —（`cloudError`） | **fail closed**：不给继续的入口，只给「再读一次」。不知道云端有什么就动手，等于盲删 |

判定是纯函数（`src/features/journal/migration-guard.ts` 的 `assessMigration(local, cloud)`），组件只负责把四种情形画出来。

| 项目 | 结果 |
|---|---|
| 读数 | `npm run verify` **450 单测 / 38 文件**（新增 `tests/unit/migration-guard.test.ts` 9 条）；`build` 103 kB |
| 红验证 | `.cache/m3-5b-red.mjs break`：`assessMigration` 永远返回 `empty` → 单测 **3 failed**（replace 三种情形全红）；restore 后 450 全绿 |
| 覆盖边界（如实说） | 三道分支里 `empty` 与 `replace` 的**界面**只靠代码审查与类型检查，e2e 进不去——迁移卡片只在云端模式出现，而云端模式需要真会话（`docs/17` #29）。这部分要等那次手工登录后，和 M3-5 的条数验收一起补 |

为什么先做这道闸再验收：验收要真登录一次，登录后第一件事就是搬数据；闸不在，第一次真机验收就可能把已有的云记录清掉——顺序不能反。

### 8.14 逐条对 id：从「N 条」到「哪几条」

§8.13 只报了总数：`云端 12 条、本机 9 条`。这句话在真机上不够——12 和 9 可能就是同一批（比如同一账号在另一台设备上搬过一次），也可能是完全不同的两批。前一种情况直接搬没问题，后一种情况一搬就是丢数据。**总数相同不代表内容相同**。

于是补了条目级对比（`src/features/journal/migration-guard.ts`）：

| 函数 | 作用 |
|---|---|
| `idsOfStore(store)` | 本机是 `Record<id, T>`，用**键**当 id（不要读 `value.id`，两处容易不一致） |
| `idsOfLists({...})` | 云端适配器给的是数组，取元素里的 `id` |
| `diffStores(existing, incoming)` | 返 `{ existingTotal, incomingTotal, repeated, incomingOnly, existingOnly }` |
| `describeStoreDiff(diff)` | 一句人话；**`existingOnly > 0` 才会出现「会没掉」**，没损失时不许吓人 |

两个实现细节值得记：

- **id 要带类型前缀**（`workouts:w-1` / `dietEntries:d-1`）：四张表的 id 目前前缀不同，但那是约定不是保证，撞号会把「两条不同的记录」算成重复。
- **只比 id、不比内容**：搬家与导入都是整条覆盖，id 一样就等于「这条会被换成对方那份」，所以文案说「会被替换成新的那份」，不说「已同步」。

界面落点：

| 入口 | 说法 |
|---|---|
| 迁移卡片（`replace` 分支） | 逐条比过：两边重复 R 条（会被替换成新的那份）；只在新的那份里有 A 条；原来那 L 条会没掉 —— 外加一条 `先去数据页把云端这份导出来 →` 的链接（真出事时，先导再搬） |
| 数据页「导入」 | 同样一句，外加原有两步确认。**导入和迁移是同一个动作的两个入口**，只护一个等于没护 |

| 项目 | 结果 |
|---|---|
| 读数 | `npm run verify` **460 单测 / 38 文件**（`migration-guard.test.ts` 9 → 19 条）；`npx playwright test` **75 passed + 1 skipped**；`build` 103 kB |
| 红验证 | `.cache/m3-5c-red.mjs break`：把损失恒置 0（退回只看条数）→ 单测 **5 failed**、`tests/e2e/import-diff.spec.ts` **1 failed**（`data-import-diff` 期望 `1`、实际 `0`）；restore 后全绿 |
| 又一次栽在 lint 上 | 破坏版第一稿直接删掉 `existingOnly += 1` → `prefer-const` 报错、`next build` 失败，e2e「红了」只是编译不过。改成 `existingOnly = 0`（保留赋值、只改语义）才算数——**这是同一个坑的第三次**，写进 `.cache/m3-5c-red.mjs` 注释里 |
| 覆盖边界 | 迁移卡片的 `replace` 分支仍只有代码审查（需要真会话）；**导入这条入口有 e2e 守着**（本机 2 条 vs 文件 2 条：重复 1、新增 1、丢 1） |

**三处后补的打磨**（同一个决定：「说清楚」不等于「说得让人能判断」）：

| 补的东西 | 为什么 |
|---|---|
| 「看会没掉的那几条」`<details>` | 只报「会没掉 3 条」，人没法判断该不该继续；列前 5 条「训练 11-20 上肢 · 推」「体重 11-18」就一眼能认。`lostLabels()` 只给标签、不给 id（id 对人是噪音） |
| 导入侧「先导出这台的一份 →」 | 原来只在文字里写「想保留就先导出一份」，但导出按钮在上面第 01 块，等于让人自己去翻。改成预览里直接给一个能点的入口 |
| 对比算不出来时**明说** | 之前 `catch` 里静默 `setImportDiff(null)`：界面什么都不显示，人只会理解成「没有损失」——比不对比更危险。现在给一行 `[data-import-diff-note]`：「没法逐条对比（读不到现有记录），但导入还是会覆盖现有全部记录」 |

顺带把这条约束写进 `docs/14`：**迁移/导入必须原样保留 id**。`diffStores` 是拿 id 认「同一条」，id 一改，两边就全成了「新的」，闸也就白设了。
### 8.15 云端模式真会话 e2e：三个坑一次踩齐（2026-11-30）

跑通的顺序是：`npm run auth:state` 存好会话 → 起 dev（3000）→ `CLOUD_E2E_BASE=http://localhost:3000 npx playwright test tests/e2e/cloud.spec.ts`。
第一条用例第一次就是红的，红得有道理——**它挖出了一个真 bug**。

| 症状 | 根因 | 修法 |
|---|---|---|
| 云端模式里记一笔，跳详情页显示「这条记录不存在」，可 REST 里查得到这条 | `useJournal` 的 `useEffect` 一挂载就读，而 `initJournalMode()`（动态 import + `getSession()`）是异步的：**首帧那次读用的是默认本机适配器**，模式翻到 remote 后也没人重读 | `useJournalModeGate()` 给出 `{ ready, mode }`；所有列表钩子「没 ready 不读，依赖数组带 mode」；`journal-mode-store` 的 `initJournalMode()` 改成返回 promise（`inflight`），新增 `journalModeReady()` 与 `readAfterMode()`，把 5 个直接读点（详情、开练页两处、计划表单）都包起来 |
| 云端模式下列表显示三条示例训练 | 同上：示例播种发生在「还是本机模式」的那一瞬间 | `seedIfLocal()`：`isRemoteJournal()` 为真就不播种 |
| 迁移卡片整个不渲染（`[data-migrate*]` 一个都没有） | **不是代码 bug，是测试写错了页面**：卡片挂在 `/journal/data`，用例却 `goto("/journal")` | 用例改 `goto("/journal/data")`，并在注释里写明卡片的分工位置 |

顺手补的墓碑断言（`tests/e2e/cloud.spec.ts` 第一条末尾）：云端模式下 `/journal/workout` 的表格里**不许出现**示例训练的三个主题（`下肢 · 蹲` / `上肢 · 推` / `上肢 · 拉`）。红验证 `.cache/m3-5d-red.mjs` 的做法值得记住：

- 只把 `ready: true`（拆掉「等就绪」）**测不出红**——依赖里的 `mode` 照样会触发重读。真正的守门人是「模式变了要重读」这一条。
- 有效的破坏是 `return { ready: true, mode: state.mode === "remote" ? "local" : state.mode }`：一次同时拆掉两个成因，且 `state.mode` 仍被读、`mode` 仍被依赖使用 → 能过 `tsc` + `eslint`（这条纪律已经栽过三次：破坏点编译不过时「红了」什么都没证明）。

三个环境坑（都会伪装成「代码坏了」）：

1. **`next build` 与 `next dev` 共用 `.next`**：dev 开着时跑 e2e，构建把 `.next` 覆盖，dev 立刻 `Cannot find module './897.js'`、`/login` 500。修法：`next.config.mjs` 加 `distDir: process.env.NEXT_DIST_DIR || ".next"`，`playwright.config.ts` 的 webServer `env` 传 `NEXT_DIST_DIR=.next-e2e`（`.gitignore` 与 eslint ignores 一并加上）。
2. **按端口杀进程才靠谱**：`CommandLine like '*next*dev*'` 匹配不到 npm 包装进程，旧 dev 还在监听 3000，新起的那个根本没接管——表现是「重启了还 404」。
3. **`package.json` 写回不能带 BOM**：PowerShell 的 `Set-Content -Encoding utf8` 会加 BOM，`next build` 直接 `SyntaxError: Unexpected token '﻿'`。要用 `[System.IO.File]::WriteAllText(..., UTF8Encoding($false))`。

### 8.16 真迁移验收：8 条 → 3 条，id 一个没变（2026-12-01）

这一步必须由人来点——迁移是**替换**语义，点下去云端就只剩本机那一批；测试若替人做这个决定，就等于把「真库被清」写进了流水线。所以流程是：把窗口开到数据页 → 人在卡片上点两步确认 → 事后用 REST 独立核对。

| 核对项 | 结果 |
|---|---|
| 迁移前云端 | 8 条训练（全是 `云端 E2E …` / `探针训练 A·B` 这类测试残留） |
| 迁移前本机 | 3 条（`w-manual-1796055454590-{1,2,3}`） |
| 卡片是否说清 | 是：「原来那 8 条会没掉」+ 可展开逐条名单 |
| 备份 | 点确认后**先**下载 `exercise-backup-before-migrate-2026-12-01.json`，再搬 |
| 迁移后 `workouts` | **3 条**，id 原样（`w-manual-…`），日期与主题未变 |
| 迁移后 `workout_sets` | **6 条**（55/50、60/55、65/60，与种子逐条一致） |
| 其它表 | `diet_entries` / `body_metrics` / `routines` 均 0，`profiles` 1 |
| 再搬不翻倍 | 以同一批 id 走一次 `on_conflict=owner_id,id` 的 upsert（`importJournalText` 依赖的正是这条）→ 200，条数**仍是 3** |

核对手段：`tests/e2e/.auth/state.json` 里 cookie 存的是 base64 会话，用 `refresh_token` 换新 access token 后直接打 PostgREST（`select=id` 只取键）。这也解释了「云端 e2e 为什么会突然 401」——access token 约一小时过期，`state.json` 得重存（`docs/17` #29 的已知限制）。
