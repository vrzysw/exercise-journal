# 03 · 人体肌肉模块（步骤 3 交付）

## 1. 页面与路由

| 路由 | 文件 | 类型 | 说明 |
|---|---|---|---|
| `/muscles` | `src/app/muscles/page.tsx` | 动态（读 searchParams） | 三轴筛选 + 按肌群分组的卡片列表 |
| `/muscles/[slug]` | `src/app/muscles/[slug]/page.tsx` | 静态（`generateStaticParams`，10 条） | 详情：附着 / 功能 / 关节动作 / 关联动作 / 关联器械 |
| 未知 slug | 同上 | — | `notFound()` → 全局 404 |

## 2. 筛选契约（改动前先读这段）

筛选走 **URL query，不用 useState**：

```
/muscles?region=trunk&group=chest&layer=superficial
```

| 参数 | 取值来源 | 非法值处理 |
|---|---|---|
| `region` | `REGION_LABELS` 的 key | 判非 → 忽略该轴（不 404） |
| `group` | `MUSCLE_GROUPS[].id` | 判非 → 忽略 |
| `layer` | `LAYER_LABELS` 的 key | 判非 → 忽略 |

三个轴取**交集**。非法值忽略而非报错：用户手改 URL 多是笔误，给他一个报错页没有信息量。

**为什么不用客户端状态**：结果要能分享、刷新、被索引；服务端筛选换成 Supabase 后就是一条
`where`，而不是把全表拉到前端 filter。代价是每次点击是一次导航。等真的需要即时响应再升级。

## 3. 组件边界

```
src/features/muscles/
  MuscleCard.tsx        卡片：中英+拉丁名、肌群·层次、已校对徽标、关节动作前 3 个
  MuscleGroupSection.tsx 一个肌群 = 小标题 + 网格
  AnatomyField.tsx      解剖字段单元：value 为 null 显示「待校对」而非省略整行
  index.ts              唯一出口（app/ 只从 "@/features/muscles" 导入）

src/components/ui/FilterRow.tsx   通用筛选轴（器械/用餐页可直接复用）
```

卡片**故意不显示**起止点摘要：那是详情页的内容。列表塞满解剖句子会让 10 张卡变成一堵墙。

## 4. 数据诚实度（本模块的核心约束）

| 情形 | 表现 |
|---|---|
| `anatomy.verified = true` | 右上角「已校对」，详情页显示出处 |
| `anatomy.verified = false` | 右上角「待校对」+ 详情页顶部橙色提示条 |
| `origin/insertion/innervation = null` | 该行显示斜体「待校对」，**不隐藏** |

隐藏与"没有这个结构"在解剖语境下是两回事，所以宁可留一行空的。

`functions` 与 `jointActions` 属于通识内容，不受 `verified` 约束——所以待校对的三角肌
也能显示「中束外展肩关节」这类功能描述。

## 5. 关系反查（单向拥有的验证点）

详情页的关联数据全部由**对方**拥有，肌肉侧只查不算：

```ts
listExercisesForMuscle(muscleId)          // exercise.primaryMuscleIds / secondaryMuscleIds
listEquipmentForMuscle(muscleId)          // equipment.targetMuscleIds（一级：谁直接以它为目标）
listEquipmentUsageForMuscle(muscleId)     // 二级：肌肉 → 动作 → 器械
```

**器械为什么有两条路**（步骤 7 联调时补的）：只有一级关系时，胸大肌页面只剩龙门架与双杠
——因为杠铃哑铃是通用载荷、`targetMuscleIds` 按规矩为空。用户看到的是"练胸不用器械"，
一个明显错误的印象。所以加了一条二级反查：把这块肌肉的动作所用到的器械也汇总上来，
按动作数排序，器械自己声明过目标的额外打「直接目标」标。

两条路在页面上**合成一个列表**再渲染。合并而不是并列两个板块，是因为龙门架同时满足两条路径，
并列会重复出现——那比缺数据更像 bug。页面的 `equipmentRows` 就是这个并集（`src/app/muscles/[slug]/page.tsx`）。

由此产生两个"看着像缺数据、其实是设计"的结果：

1. 杠铃、哑铃只在二级反查里出现（通过动作），一级反查里永远为空 —— 这是对的。
2. 动作分「主发力 / 协同」两组显示，同一动作不会同时出现在两组。

## 6. 已知限制

| 限制 | 原因 | 何时处理 |
|---|---|---|
| 无人体示意图 | 分区一旦调整图要重画，是沉没成本 | 若做，用抽象分区框图而非写实人体 |
| 肌群单选 | 筛选轴是单选，`group` 不支持多选 | 数据结构已就绪，改 UI 即可 |
| 卡片网格会出现"孤卡" | 某肌群只有 1 块时右侧留白 | 视觉问题，非结构问题 |
| 二级器械反查不计权重 | 只数"几个动作用到"，不区分主发力/协同 | 若要排序更准，得给动作加 contribution 权重 |

## 7. 验收证据（实测）

| 项 | 结果 |
|---|---|
| `/muscles` 无筛选 | 25 块，25 已校对 |
| `?region=trunk` | 11 块 |
| `?group=thigh` | 4 块（股四头肌、股二头肌、半腱肌、半膜肌） |
| `?layer=deep` | 12 块 |
| `?region=trunk&group=chest` | 3 块（胸大肌、胸小肌、前锯肌） |
| `?region=upper-limb&group=abdomen` | 0 块 → 空状态文案 + 清除筛选 |
| `/muscles/pectoralis-major` | 起止点/神经支配齐全，4 个主发力动作 + 2 协同，器械 6 台（其中龙门架、双杠标「直接目标」） |
| `/muscles/serratus-anterior` | 出处显示 StatPearls 篇名，1 个关联动作，0 台器械（并解释原因） |
| `/muscles/nope-xyz` | 404 |
| 横向溢出（390/768/1440） | 9/9 无溢出 |
| `tsc --noEmit` | exit 0 |

## 8. 步骤 5.5：从 10 块扩到 25 块，并全部给出处

用户 m01144 立的规矩是「数据必须来自官方认可来源，不能自己以为」。所以这次扩容的
第一原则不是"覆盖更多肌肉"，而是**每块肌肉的起止点与神经支配都能被回查**。

| 来源 | 覆盖 | 引用形式 |
|---|---|---|
| StatPearls《Anatomy, Thorax, Muscles》(Tang & Bordoni, 2023) | 胸小肌、前锯肌 | `label` 带篇名与更新日期 + url |
| StatPearls《Anatomy, Back, Extrinsic Muscles》表 (NBK537216) | 斜方肌、菱形肌、肩胛提肌 | 同上 |
| StatPearls《Anatomy, Back, Muscles》(NBK537074) | 竖脊肌 | 同上 |
| StatPearls《…Deltoid Muscle》(NBK537056) | 三角肌 | 同上 |
| StatPearls《…Arm Muscles》(NBK554420) | 肱二头肌、肱三头肌、肱肌、喙肱肌 | 同上 |
| StatPearls《…Anterolateral Abdominal Wall》(NBK525975) | 腹外斜肌、腹内斜肌、腹横肌 | 同上 |
| StatPearls《…Gluteus Medius Muscle》(NBK557509) | 臀中肌 | 同上 |
| StatPearls《…Hamstring Muscle》(NBK546688) | 股二头肌、半腱肌、半膜肌 | 同上 |
| StatPearls《…Gastrocnemius Muscle》(NBK532946) | 腓肠肌、比目鱼肌 | 同上 |
| 《Gray's Anatomy》第 42 版 | 胸大肌、背阔肌、股四头肌、臀大肌、腹直肌（最早录入的 5 块） | 教材口径，无 url |

两条执行细节，都是被踩过才知道的：

1. **NCBI 直链会撞反爬**。`https://www.ncbi.nlm.nih.gov/books/NBKxxxxxx/` 会返回
   「Checking your browser」；换成 `https://www.ncbi.nlm.nih.gov/sites/books/NBKxxxxxx/?report=printable`
   才能拿到正文。所以 sourceRef.url 存的是**可读版**路径，不是常规路径。
2. **找不到 NBK 号时用 E-utilities 定位**：`esearch.fcgi?db=books&retmode=json&term=<核心词>[Title]`
   拿 id，再 `esummary.fcgi?db=books&retmode=json&id=<ids>`，返回里的 `chapteraccessionid`
   就是 NBK 号。用整标题（带冒号）搜会 0 结果，只搜核心词才对。

代价与取舍：`anatomy.verified` 现在 25/25 全为 true，"待校对"这条展示路径暂时没有样本。
代码与文案都保留着——将来新增肌肉时仍应先落 null、再补出处，不要因为现在全绿就删掉这套机制。

