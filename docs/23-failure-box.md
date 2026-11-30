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
| 试太多次 | `attempts + 1 >= MAX_DELIVERY_ATTEMPTS`（= 5） | 挂起（failed） |

`MAX_DELIVERY_ATTEMPTS = 5` 的取舍：5 次 ≈ 1+2+4+8 秒退避，够扛过地铁里的一段断网；
再多就是在骗人说「马上就好」。**放弃自动重放 ≠ 丢弃操作**，操作仍在队列里，只是等人处置。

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
  （`2026-11-30 · 下肢 · 蹲`）、试过几次、云端原话，以及两个按钮：
  - 「重试这条」→ `retryQueuedOperation(id)`，回 pending、退避清零、立刻同步一次；
  - 「丢弃这条」→ `discardQueuedOperation(id)`，**只放弃同步这一步**，本机记录不动，
    之后用户再编辑这条记录会重新排一条新的同步。

页头角标也改了：pending 归零而 failed 不为零时显示「同步失败 n」。
否则自动重放一放弃，角标就消失——用户以为同步好了，其实那条还压着。

## 5. 测试

- `tests/unit/outbox.test.ts`：失败态 8 条（普通失败仍 pending、终局立刻 failed、
  failed 不再被 `dueOperations` 捡起、手动重试回 pending 且保留 attempts、
  老数据按 pending 读、合并后重新排队、`pendingCount` vs `totalCount`、上限常量）。
- `tests/unit/transport-error.test.ts`：`isTerminalFailure` 8 条（23514 / 42501 / 4xx → 真；
  408 / 429 / 5xx / 断网 / 空 code → 假；`Error.cause` 里也认）。
- `tests/e2e/outbox-failure.spec.ts`：3 条（逐条列出来并说清原因与次数；
  丢弃后队列清空但本机记录还在；重试后回到 pending）。
- **红验证** `.cache/m4-7-red.mjs break|restore`：破坏「终局判定」「dueOperations 跳过 failed」
  「丢弃不落盘」三处 → 单测 **5 failed**、e2e **1 failed**（「丢弃这条」那条）；还原后全绿。

## 6. 踩过的坑

1. **破坏点必须能编译**：第一版把 `op.status !== ""` 当破坏，TypeScript 直接报「类型没有重叠」，
   `next build` 失败——红验证看起来「红了」，其实是编译挂了，什么也没证明。
2. **e2e 红验证必须配新构建**：3100 上跑着手工起的旧构建时，Playwright 会复用，
   破坏代码也照样绿（M4-6 也踩过一次）。
3. **页头角标在 DOM 里有两份**：`SiteHeader` 的桌面导航与移动行各渲染一次 `AccountMenu`，
   按 `[data-outbox-failed]` 直接数会得到 2。测试要按 `section[data-outbox-failed]` 定位面板。
4. **别把内部 id 端给用户**：`w-1723…` 对用户没意义，从操作 payload 里挑
   `sessionName` / `date` / `weightKg` 拼一句人话，挑不到就只显示动作名。

## 7. 不做的事

- **不做「撤销删除」与失败箱的混合语义**：删除记录有 10 秒撤销窗口（`use-undo.ts`），
  那是「本机行为」；失败箱管的是「送不到云端的那一步」。两者混在一起会出现
  「丢弃了同步，但记录还在，撤销条却已经过期」这种没人能解释的状态。
- **不做自动清理**：失败项只有人点才会消失。静默丢数据比看见一条丑陋的失败更糟。
- **不做逐条重放的进度条**：目前点「重试这条」会触发一次整批同步，
  逐条动画只会让「到底试到哪了」更难看清。
