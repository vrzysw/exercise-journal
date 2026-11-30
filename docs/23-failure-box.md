# 23 · 失败箱：同步不了的那几条怎么办

> 一句话：**排队的事分两种**——「等会儿会好」的继续等，「再试也没用」的挂出来让人决定。
> 这一步只解决后者，不碰删除与撤销。

## 1. 为什么要有这一步

2026-11-30 那次真实事故：

1. 用户断网记了一笔，训练时长填 **0**；
2. 数据库有约束 `check (duration_min is null or duration_min between 1 and 600)`；
3. 联网重放时云端回 `23514`（违反检查约束）；
4. 队列按 M3-4 的设计**「失败永不出队」**——这是故意的（不许静默丢数据）；
5. 于是页头永远「同步中…」、数据页永远「待同步 1 条」，界面一直在说「马上就好」。

真正的问题不是「失败没有重试」，而是**界面分不清「等会儿会好」和「再试一万次也不会好」**。
`duration_min` 归一化（提交 `d5a54df`）修掉了那一类数据问题，但任何一次云端拒收都会重演同样的沉默。

## 2. 两条判据

一条操作重放失败后，`isTerminalFailure(cause)`（`src/data/sync/transport-error.ts`）决定走向：

| 情况 | 判据 | 结果 |
| --- | --- | --- |
| 够不着服务器 | `isTransportFailure()`：`Failed to fetch` / `NetworkError` / `AbortError` / `status === 0` / 有 `code` 字段但为空且无 `status` | 继续退避排队（pending） |
| 云端明确拒收 | `status` 4xx 且不是 408/429；或 PostgREST 的 `code` 非空（`23514` 约束、`42501` 权限、`22P02` 类型） | 挂起（failed），不再自动重试 |
| 服务端出错 | `status` 5xx | 继续退避（多半是暂时的，宁可多试） |
| 被拒收太多次 | `!isTransportFailure(error) && attempts + 1 >= MAX_DELIVERY_ATTEMPTS`（= 5） | 挂起（failed） |

`MAX_DELIVERY_ATTEMPTS = 5` 的取舍：5 次 ≈ 1+2+4+8 秒退避，够扛过地铁里的一段断网；
再多就是在骗人说「马上就好」。**放弃自动重放 ≠ 丢弃操作**，操作仍在队列里，只是等人处置。

**次数上限只对「被云端拒收」计数**（M4-8 改）：断网属于「还没送到」，不是「送不进去」——
地铁里断网十分钟、每次重放都断，不该因此把它判死。这条判据的改动很便宜，却决定了
「离线几小时」这种真实场景下队列会不会自己作废。

## 2.1 人话层：云端原话不直接给用户看

`src/data/sync/failure-copy.ts` 的 `describeQueuedFailure()` 把 `lastError` 翻成三段：

```ts
interface QueuedFailureCopy {
  human: string;                     // 一句话说清发生了什么
  hint: string;                      // 下一步能做什么
  action: "sign-in" | null;          // 需要人动手时才给出口
}
```

规则表按关键词**有序**匹配（权限先于约束：同时命中时真正拦路的是权限）：

| 关键词 | 人话 | 出口 |
| --- | --- | --- |
| `42501` / permission denied / row-level security | 云端说这条记录不属于你 | 「去登录」→ `/login` |
| `23514` / check constraint / 违反检查约束 | 这条的数据不符合云端规则（例：时长只能 1–600 分钟） | — |
| `23505` / duplicate key | 云端已经有同号记录 | — |
| `23503` / foreign key | 这条引用了一条云端没有的记录 | — |
| `22P02` / invalid input syntax | 某个字段的类型不对 | — |
| 太大 / too large / payload | 这一条太大，送不出去 | — |
| 都不匹配 | 云端拒收，但没说清原因 | — |

原文不删，收进 `<details data-failed-detail>`「看云端原文」：懂行的人仍然能拿到 `23514` 这种线索。

## 3. 数据形状（向后兼容）

`OutboxOperation` 新增两个字段：

```ts
status: "pending" | "failed";
failedAt: string | null;      // 被判为 failed 的时刻；pending 时为 null
```

`coerceOutbox()` 对**没有 `status` 的老数据一律当 `pending`** ——
缺字段意味着「那时还没有失败箱」，不意味着「已经放弃」。
`appendOperation()` 在新建与被合并替换时都强制重置为 `pending`：
用户又编辑了这一行，就说明他还想让这条同步成功，之前的放弃结论作废。

`pendingCount()` 只数 pending（页头角标与「待同步」块用它），
`totalCount()` 数全部（队列容量闸用它，否则失败项会悄悄吃满 200 条配额）。

## 4. 界面

`/journal/data` 顶部最多两块：

- **「待同步 n 条」**（原样，`data-outbox-panel`）：还会自己重试的；
- **「同步不了的 n 条」**（`data-outbox-failed`）：每条给动作名、人类可读的目标
  （`2026-11-30 · 下肢 · 蹲`）、人话原因（见 §2.1）、可展开的云端原文、
  「试了 N 次 · M月D日 HH:MM 起不再重试」，以及按钮：
  - 「重试这条」→ `retryQueuedOperation(id)`，回 pending、退避清零、立刻同步一次；
  - 「丢弃这条」→ **点一次只是进入确认态**（`data-outbox-discard` → 「确认丢弃？」+`data-outbox-discard-confirm`），
    确认后才 `discardQueuedOperation(id)`：**只放弃同步这一步**，本机记录不动，
    之后用户再编辑这条记录会重新排一条新的同步。对齐 `DietLogPanel` 的两击删除，不弹窗；
  - 权限类错误额外给一个「去登录」（`data-failed-signin` → `/login`）——那是唯一能自救的动作。

失败项攒到 `MAX_FAILED_WARN = 15` 条时，块顶出现一句提醒（`data-outbox-failed-hint`）。
它**不是上限**：失败项与排队项共用 `MAX_OUTBOX_OPERATIONS = 200`，绝不因为「太多」自动丢弃。

页头角标拆成两个短 chip（`data-outbox-badges` 内 `待同步 N` / `失败 M`），而不是拼成
`待同步 2 · 失败 1`：390 宽一行放不下，会把「登录」挤掉；而且这两件事的紧急程度不同——
「待同步」会自己好，「失败」不会。`同步中…` 仍在进行时单独显示。

## 5. 测试

- `tests/unit/outbox.test.ts`：失败态 8 条（普通失败仍 pending、终局立刻 failed、
  failed 不再被 `dueOperations` 捡起、手动重试回 pending 且保留 attempts、
  老数据按 pending 读、合并后重新排队、`pendingCount` vs `totalCount`、上限常量）。
- `tests/unit/transport-error.test.ts`：`isTerminalFailure` 8 条（23514 / 42501 / 4xx → 真；
  408 / 429 / 5xx / 断网 / 空 code → 假；`Error.cause` 里也认）。
- `tests/e2e/outbox-failure.spec.ts`：3 条（逐条列出来并说清原因与次数；
  丢弃后队列清空但本机记录还在；重试后回到 pending）。
- `tests/unit/failure-copy.test.ts`（M4-8）：8 条（42501 给登录出口、23514 提 1–600、
  23505、23503、22P02、兜底「没说清原因」、null/空白不抛、权限优先于约束）。
- `tests/e2e/outbox-failure.spec.ts`（M4-8 增补）：人话可见、`<details>` 默认收起、点开才有 `open`、
  约束错误不给「去登录」、权限错误给 `/login` 的出口、丢弃需两次点击。
- **红验证** `.cache/m4-7-red.mjs break|restore`：破坏「终局判定」「dueOperations 跳过 failed」
  「丢弃不落盘」三处 → 单测 **5 failed**、e2e **1 failed**（「丢弃这条」那条）；还原后全绿。
- **红验证** `.cache/m4-8-red.mjs break|restore`：破坏「人话规则表」「详情页查队列」
  「丢弃二次确认」三处 → 单测 **6 failed**、e2e **5 failed**；还原后 420 单测 / 68 e2e 全绿。

## 6. 踩过的坑

1. **破坏点必须能编译**：第一版把 `op.status !== ""` 当破坏，TypeScript 直接报「类型没有重叠」，
   `next build` 失败——红验证看起来「红了」，其实是编译挂了，什么也没证明。
2. **破坏点还要能过 lint**（M4-8 又踩）：`&& false` 触发 `no-constant-condition`、
   把 hook 换成常量触发 `no-unused-vars`，`next build` 照样挂。破坏要选在**运行期语义**上，
   破坏完先跑一遍 `tsc --noEmit` + `eslint .`，两者都干净再去跑测试。
3. **e2e 红验证必须配新构建**：3100 上跑着手工起的旧构建时，Playwright 会复用，
   破坏代码也照样绿（M4-6 也踩过一次）。
4. **页头角标在 DOM 里有两份**：`SiteHeader` 的桌面导航与移动行各渲染一次 `AccountMenu`，
   按 `[data-outbox-failed]` 直接数会得到 2。测试要按 `section[data-outbox-failed]` 定位面板。
5. **别把内部 id 端给用户**：`w-1723…` 对用户没意义，从操作 payload 里挑
   `sessionName` / `date` / `weightKg` 拼一句人话，挑不到就只显示动作名。

## 7. 不做的事

- **不做「撤销删除」与失败箱的混合语义**：删除记录有 10 秒撤销窗口（`use-undo.ts`），
  那是「本机行为」；失败箱管的是「送不到云端的那一步」。两者混在一起会出现
  「丢弃了同步，但记录还在，撤销条却已经过期」这种没人能解释的状态。
- **不做自动清理**：失败项只有人点才会消失。静默丢数据比看见一条丑陋的失败更糟。
- **不做逐条重放的进度条**：目前点「重试这条」会触发一次整批同步，
  逐条动画只会让「到底试到哪了」更难看清。
