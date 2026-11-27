# 日志仓储的适配器层（M3-1）

> 目的只有一个：**换后端时页面一行都不用改**。本文记录这一层为什么存在、边界在哪、将来怎么接 Supabase。

## 1. 为什么现在就要拆

M0–M2 期间，日志的读写、校验、迁移、导出**全在 `src/data/repositories/journal.ts` 一个文件里**（约 700 行）。
页面通过 `@/data/repositories` 拿函数，直连 localStorage 实现。

这在只有一种存储时是对的：改一处就生效。但它有两个代价：

1. **换后端要改遍调用方**——如果页面直接调实现函数，接 Supabase 时每个组件都得改；
2. **没有边界就分不清"数据从哪来"和"数据怎么算"**——`summarizeWorkout()` 这类纯计算被写死在同一层里。

M3 的目标是「同一份数据，本地一份、云端一份」，所以在动 Supabase 之前先把**接缝**留出来。

## 2. 三层结构

```
页面 / 功能组件
      │  import { listWorkouts, createWorkout, ... } from "@/data/repositories"
      ▼
src/data/repositories/journal.ts        ← 薄壳：只有转发，没有逻辑
      │  getJournalAdapter()
      ▼
src/data/adapters/index.ts              ← 工厂：唯一决定「数据从哪来」的地方
      │
      ▼
src/data/adapters/local-journal-adapter.ts   ← 现在唯一实现（localStorage）
      │
      ▼
src/data/repositories/journal.local.ts       ← M0–M2 的全部实现，逻辑一字未改
```

- `src/data/adapters/journal-adapter.ts`：**契约**，29 个方法，全部 `async`。
- `src/data/adapters/local-journal-adapter.ts`：本地实现，**只做转发**，不写逻辑。
- `src/data/adapters/index.ts`：`getJournalAdapter()` / `setJournalAdapter()` / `resetJournalAdapter()`。
- `src/data/repositories/journal.ts`：出口薄壳，每个函数一行 `getJournalAdapter().xxx()`；
  纯计算（`routineToSetDrafts`、`summarizeWorkout`、`EMPTY_STORE`）与类型仍然直接 re-export。

## 3. 四条边界约定（写远端实现的人必须守住）

1. **一律 async**：本地实现现在同步返回也没关系，调用方早就 `await` 了；
2. **写失败要说出来**：能用返回值表达的（布尔 / `"restored" | "conflict" | "failed"`）就返回，
   其余抛错——**不要静默吞掉**。M0-3 的配额满事故就是「没存上但界面说存了」；
3. **不返回内部 store 引用**：`getJournalStore()` 给的是快照，调用方改它不影响存储；
4. **派生逻辑不进适配器**：`routineToSetDrafts` / `summarizeWorkout` 是纯计算，远端实现不该被迫重写。

## 4. 接 Supabase 时怎么加

```ts
// src/data/adapters/index.ts
import { remoteJournalAdapter } from "./remote-journal-adapter";

let current: JournalAdapter = localJournalAdapter;

export function useRemoteJournal() {
  current = remoteJournalAdapter;   // 登录成功后调用一次
}
```

页面、组件、e2e 都不用动。这也是 M3-2 的验收前提：**切换适配器只改一个工厂函数，现有 31 条 e2e 全绿**。

## 5. 为什么不做成「每张表一个适配器」

`workouts` / `body_metrics` / `diet_entries` / `routines` 四张表将来在 Supabase 里是四张表，
但它们在界面上**共享同一个 store、同一套撤销与导出语义**（导出要一次拿到全部、导入要整体覆盖）。
拆成四个适配器会出现「导入只成功一半」的状态，而这正是最难查的 bug。
所以契约按 **store** 切，不按表切。

## 6. 验收读数（M3-1）

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**197 单测 / 20 文件**（新增 `tests/unit/journal-adapter.test.ts` 6 条） |
| `npx playwright test` | **31 passed**（页面零改动的直接证据：一行业务代码都没动，全套 e2e 照样绿） |
| `npm run build` | exit 0，首屏共享 JS 无变化（适配器是纯 TS，无新依赖） |
| 红验证（`.cache/m3-1-red.mjs break`） | ① 工厂写死返回本地实现 → 「换掉实现后出口跟着换」2 failed ② `createRoutine` 绕过适配器直连本地 → 同组 2 failed；`restore` 自检通过后 6 全绿 |
| 代码量 | `journal.ts` 从 726 行降到 ~120 行薄壳；`journal.local.ts` 原样保留 |

## 7. 已知取舍

- **两套文件名的记忆成本**：`journal.ts`（出口）与 `journal.local.ts`（实现）只差一个后缀，
  改实现时容易改错文件。缓解：两个文件头部都写了「这个文件是什么、另一个在哪」。
- **多余的一跳**：每次调用多一次对象属性查找，可以忽略（日志操作本来就在等 localStorage）。
- **类型来源**：输入类型（`WorkoutInput` 等）仍在 `journal.local.ts`，出口 re-export。
  等 M3-2 建 `remoteJournalAdapter` 时如果两边类型开始分叉，再把输入类型提到 `src/domain/`。
