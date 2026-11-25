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

## 7. 验收证据（阶段一第 5 步实测 · 数字是当时的快照）

> ⚠️ 本节数字是**阶段一第 5 步收工时**的（库里有 25 块肌肉）。M1-1 之后库里是 60 块，当前数字看 §9.6；这里保留原样，是为了让"那一步到底验了什么"可追溯，不是过期没改。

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

## 9. M1-1：25 → 60 块（2026-11-24）

### 9.1 结果

| 肌群 | 之前 | 现在 | 新增 |
|---|---|---|---|
| 胸 `chest` | 3 | 5 | 锁骨下肌、肋间外肌 |
| 背 `back` | 5 | 10 | 菱形小肌、大圆肌、多裂肌、上后锯肌、下后锯肌 |
| 肩 `shoulder` | 1 | 5 | 冈上肌、冈下肌、小圆肌、肩胛下肌（肩袖四肌） |
| 臂 `arm` | 4 | 8 | 肱桡肌、桡侧腕屈肌、尺侧腕屈肌、桡侧腕长伸肌 |
| 腹 `abdomen` | 4 | 7 | 膈肌、腰方肌、锥状肌 |
| 臀 `glute` | 2 | 5 | 臀小肌、梨状肌、阔筋膜张肌 |
| 腿 `thigh` | 4 | 14 | 股外侧/内侧/中间肌、髂腰肌、长/大/短收肌、股薄肌、缝匠肌、耻骨肌 |
| 小腿 `calf` | 2 | 6 | 胫骨前肌、腓骨长肌、胫骨后肌、跖肌 |
| **合计** | **25** | **60** | **35** |

`npm run check:data` 实测：`肌肉 60 / 器械 14 / 动作 32 / 食物 14 / 餐食 4`，0 ERROR。
出处分布：`gray` 5 条（最早那 5 块）、`SP`（StatPearls）20 条、`M1` 35 条。

### 9.2 为什么这一轮换了来源

阶段 5.5 那批用 StatPearls（NCBI Bookshelf），但这次**整批失效**，三个都是实测过的：

| 来源 | 现象 |
|---|---|
| `ncbi.nlm.nih.gov/books/NBK…` | HTTP 200，但正文是 "Checking your browser - reCAPTCHA"（换 `?report=printable` 也一样） |
| `statpearls.com` | Cloudflare 403 |
| PubMed 精确标题检索 | `"Anatomy, Shoulder and Upper Limb, Supraspinatus Muscle"[Title]` → 0 条；无 api-key 时 E-utilities 限速 3 次/秒，连发直接 `API rate limit exceeded` |
| OpenStax《A&P 2e》§11-3 / 11-4 / 11-5 | 页面能抓，但 **§11-6（下肢）0 张表**，§11-5 的两张表只覆盖胸带与手内肌 → 无法批量取样 |

所以这一轮改成「**逐块找一页能打开、正文里能搜到那句话的页面**」，按「高校/开放教材 > 科普教科书 > 百科」排优先级：

| 来源 | 条数 | 覆盖 | 许可/口径 |
|---|---|---|---|
| Wikipedia（英文版肌肉条目） | 22 | 肩袖其余三肌、锁骨下肌、肋间外肌、菱形小肌、多裂肌、上/下后锯肌、腰方肌、锥状肌、臀小肌、梨状肌、阔筋膜张肌、肱桡肌、短收肌、股薄肌、缝匠肌、耻骨肌、胫骨前肌、腓骨长肌、胫骨后肌、跖肌 | CC BY-SA 4.0，label 里写明 |
| TeachMeAnatomy（区域综述页） | 8 | 前臂前/后群（3）、大腿前/内侧群（5） | 一页覆盖多块，复用同一条目 |
| Loyola University Chicago Gross Anatomy Dissector | 2 | 冈上肌、肩胛下肌（逐块一页，含起止点与神经） | 高校解剖教学资料 |
| Wheeless 骨科教科书（Duke） | 1 | 大圆肌 | 骨科视角，起止点写法与解剖教材略有出入 |
| OpenStax《Anatomy and Physiology 2e》§11.4 | 1 | 膈肌 | CC BY 4.0 |
| 《Gray's Anatomy》第 42 版 | 5 | 最早录入的 5 块（未动） | 教材口径 |

### 9.3 怎么证明"这些字有出处"

35 条不是抄完就算，跑了一遍可回查：

1. 抓每个 URL，**HTTP 200**；
2. 从正文里取一段**原句片段（归一化后前 45 字符）**，用 `includes` 在页面纯文本里找；
3. 35/35 全部命中，`evidence` 与 URL 一起落在临时 JSON 里对照。

诚实边界（写在 docs 里比藏着强）：

- 命中的证据证明「这个页面确实在讲这块肌肉的这些结构」，**不等于**中文文案是逐字翻译；
- 中文是据该页整理的转述；起止点如果有出入，改的时候以页面原文为准；
- 复用同一综述页的 8 条（TeachMeAnatomy），label 里写的是页面标题而不是"某块肌肉"，读者点进去要能自己找到对应段落；
- 脚本是一次性的，没留在仓库里（避免变成"一键造 35 条数据"的开关）；方法写在这里，下一批照着做。

### 9.4 出处为什么集中成一张 `M1` 表

`src/data/mock/muscles.ts` 里 35 条新肌肉的写法是：

```ts
const M1 = {
  supraspinatus: cite("Loyola University Chicago · Gross Anatomy Dissector · Supraspinatus", "https://www.lumen.luc.edu/…/sups.htm"),
  …
} as const;

// 条目里
anatomy: M1.supraspinatus,
```

两个原因：

1. **35 条 URL 手抄进条目正文，错一个字母就是死链**；集中一条表，改一次全生效；
2. `scripts/check-data.mjs` 认「常量名 + 最后一段」的写法（和 `SP.thorax` 一样），所以 `M1.supraspinatus` 必须能在表里查到 key `supraspinatus`——**表里 key 用 camelCase，别加引号**。

踩过的坑：label 里用 ASCII 单引号（`Wheeless' Textbook…`）会让 check-data 的 `cite("label","url")` 正则提前截断，导致该条被判"anatomy 无法解析"。label 里别出现未转义的单引号。

### 9.5 曾经的 WARN：35 条"孤儿肌肉"（已归零）

M1-1 收工时 `npm run check:data` 报过 `! WARN 35 条（不拦提交）：孤儿肌肉 m-xxx（没有任何动作以它为主/次目标）`。

当时的判断是**预期状态**，不是漏填：库里只有 32 个动作，而 M1-2 要把动作扩到 120，新增动作会自然引用这批肌肉。处理原则：

- 别为了消掉 WARN 去给动作硬塞肌肉（那才是真的编数据）——所以呼吸辅助肌（膈肌 / 肋间外肌 / 上下后锯肌）挂到了 90-90 呼吸与死虫，而不是硬塞给肩胛动作；
- M1-2 收工后复查。

**结果（M1-2 已收工）**：88 个新动作把这 35 块孤儿全部接住，`check:data` 的 WARN 归零，`tests/unit/exercises.test.ts` 里那条「60 块肌肉无孤儿」成了常驻不变量——以后再加肌肉忘了配动作，测试会红。

