# 第 4 章 · TypeScript：给数据"上户口"

> 学完你要能回答：**类型是什么？为什么它帮我省时间？我看到一堆 `<>` 不再发慌。**

---

## 4.1 从一句报错说起

你写代码时如果见过这种红波浪线：

```
Type 'string' is not assignable to type 'number'.
```

意思是：**这个位置应该放数字，你给了文字。**
没学过类型的人会觉得"这不是管太多了吗"。但请想象这个场景：

> 你做了个肌肉卡片，字段叫 `distance`（距离）。
> 三个月后你写日志页面，顺手也用了 `distance` 表示"练了几公里"。
> 但肌肉卡片里 `distance` 其实是"肌肉深度（毫米）"。
> 用户点了卡片 → 显示"胸大肌距表面 42 公里"。

**类型系统干的就是这件事：在你还没写错的时候，先拦住。**
它在**编译时**（build/typecheck 那一步）检查，不消耗用户流量。

---

## 4.2 类型到底是什么

类型 = **对"这个位置能放什么"的承诺**。

```ts
const a: number = 42;        // a 只能是数字
const b: string = "胸大肌";   // b 只能是文字
const c: string[] = ["胸", "背"];  // c 是文字组成的数组
```

`:` 后面就是类型标注。**不加也能跑**（TS 会推断），但加上它就是文档 + 护栏。

### 为什么你的项目"全都要加"

因为你的数据模型复杂：肌肉有起止点、神经支配、关节动作；训练有组数、重量、RPE、日期。
字段一多，人脑记不住。类型 = **一份永远和代码同步的说明书**。

---

## 4.3 你项目里的核心写法（逐个讲，不堆语法）

### ① `interface` / `type`：描述一个对象的形状

`src/domain/muscle.ts:42-71`：

```ts
export interface Muscle {
  id: MuscleId;
  slug: string;
  nameZh: string;
  nameEn: string;
  latinName: string | null;   // 拉丁名可能没有 → null
  region: Region;
  group: MuscleGroupId;
  layer: MuscleLayer;
  origin: string | null;      // 起点（出处）
  insertion: string | null;   // 止点
  innervation: string | null; // 神经支配
  functions: string[];
  jointActions: JointAction[];
  anatomy: Provenance;        // 解剖信息出处
  imageRef: string;
}
```

**学三个点**：
1. `string | null` 读作"文字**或**空"。这叫**联合类型（union）**。`null` 显式写出来，表示"这个字段可能是空的，你必须处理"——比 `undefined` 突然出现好一万倍。
2. `string[]` 是数组。
3. 所有字段都写了类型 → 别处漏写一个字段，编辑器立刻红。

### ② `type` 定义"一串可选值"（枚举的现代写法）

```ts
export type Region = "upper" | "trunk" | "lower" | "other";
export type MuscleLayer = "superficial" | "deep";
export type JointAction =
  | "flexion" | "extension" | "abduction" | "adduction" | ... ;
```

这叫**字符串字面量联合类型**。好处：
- 写错拼写立刻报错（`"extention"` ❌）
- 编辑器能自动补全
- 比 enum 轻，运行时没有额外代码

**你的项目里有 17 种关节动作、4 种身体区域、8 个肌群、2 个层次**——全部这样定义。

### ③ `readonly`：防止手滑改坏

```ts
async listMuscles(): Promise<readonly Muscle[]>
```

`readonly Muscle[]` 表示"这数组你不能往里 push/改元素"。
为什么？因为这是**共享数据**。你在这里改一个字段，可能十个页面同时变样。
`readonly` 让"想改"变成编译错误，逼你走正规流程。

### ④ `Promise<T>`：异步的返回值

```ts
async function listMuscles(): Promise<readonly Muscle[]> {
  return MUSCLES;
}
```

- `async` 表示"这个函数不会立刻返回，要等"
- `Promise<X>` 表示"等完了会给你一个 X"
- 调用处必须 `await`：`const muscles = await listMuscles();`

**为什么"明明同步就能返回"还要写成 async？**
为了让**将来换数据源时，调用方一行都不用改**。现在从内存数组取，将来从 Supabase 取（真的要走网络），函数签名不变。

> 这是你项目里一个很值钱的设计决定：**用异步签名锁住未来**。

### ⑤ 泛型 `<T>`：类型的"占位符"

你可能在 `useJournal.ts` 里见过 `Promise<T>` 或 `Record<string, X>`。
泛型的意思是"这个类型我先空着，用的时候再填"。

```ts
function wrapInArray<T>(value: T): T[] { return [value]; }
wrapInArray(1)      // number[]
wrapInArray("胸")    // string[]
```

**你不用会写泛型，但要会读**：
- `<T>` = "某种类型"
- `Record<K, V>` = "键是 K、值是 V 的对象"
- `Partial<X>` = "X 的所有字段都变成可选的"
- `Pick<X, "a"|"b">` = "只取 X 的两个字段"

### ⑥ 类型谓词（`is`）：给"检查"一个名字

`src/app/muscles/page.tsx:34-38`：

```ts
function isRegion(v: string | undefined): v is Region {
  return v === "upper" || v === "trunk" || v === "lower" || v === "other";
}
```

`v is Region` 读作"如果这个函数返回 true，那 v 就是 Region 类型"。
于是后面就能安全用 `v`，不会有"可能是 undefined"的报错。

**这就是"把运行时检查变成编译期保证"**——写一次，到处安全。

---

## 4.4 `strict: true` 到底开了什么

你 `tsconfig.json` 里 `"strict": true`。它一口气打开一批严格检查，最有用的三条：

| 选项 | 它拦什么 |
|---|---|
| `strictNullChecks` | `null`/`undefined` 不能当正常值用，必须判断 |
| `noImplicitAny` | 参数没写类型就报错，不许悄悄变成 `any` |
| `strictPropertyInitialization` | 类字段必须初始化 |

`any` 是最危险的类型：**它让检查全部失效**。你项目里 `eslint` 也配合查 `any`。
**原则：能不用 `any` 就不用；实在要用，写注释说明为什么。**

---

## 4.5 `tsc --noEmit` 是在干什么

```json
"typecheck": "tsc --noEmit"
```

- `tsc` = TypeScript 编译器
- `--noEmit` = "只检查，不输出文件"（因为 Next.js 自己用别的工具做编译）

所以这是**纯体检**：不产出任何东西，只告诉你哪儿类型不对。
它跑在 `npm run verify` 的第一批里，**没过就不许提交**。

---

## 4.6 类型怎么帮你在"写需求"时省时间

这是最实用的部分。以后你跟 AI 说需求时，如果能说出类型，AI 就不用猜：

❌ "加个记录训练的功能"
✅ "加个记录训练：一次训练有 name、date、若干组；每组有 reps、weight、rpe（1-10 可选）；存 localStorage；列表按日期倒序分页 50 条"

第二种说法里，**"若干组""可选""1-10""倒序""50 条"全是类型和约束**。
你越能把需求说成"字段 + 类型 + 约束"，我做得越快、错得越少。第 12 章会专门教这个。

---

## 4.7 常见错误与怎么读

| 报错 | 人话 | 怎么修 |
|---|---|---|
| `Type 'X' is not assignable to type 'Y'` | 你给了 X，这里要 Y | 看两个类型差在哪 |
| `Object is possibly 'undefined'` | 这值可能是空的 | 加 `if (!x) return;` 或用 `?.` |
| `Property 'x' does not exist on type 'Y'` | Y 上没这个字段 | 拼错了，或该字段在别的类型上 |
| `Argument of type ... not assignable` | 函数参数类型不对 | 看函数签名 |
| `Cannot find module '@/...'` | 路径别名没配/文件不存在 | 检查 `tsconfig` paths 和文件名 |
| `Type instantiation is excessively deep` | 类型套太深（少见） | 简化类型 |

**读报错的方法**：从上往下读，**第一条通常是真凶**，后面的常是连锁反应。

---

## 4.8 动手练习

**练习 1**：打开 `src/domain/muscle.ts`，把 `Muscle` 的每个字段用中文注释一遍（你已经知道中文名了）。
**练习 2**：故意制造一个错误——把某个 `.ts` 文件里给 `nameZh` 赋一个数字，然后跑 `npm run typecheck`，看报错长什么样。**看完改回来**。
**练习 3**：找出项目里 3 个用了 `| null` 的字段，想想"如果这里没有 null 会怎样"。

---

**本章一句话**：类型是写给"未来的自己"和"AI"看的说明书——它把"我以为"变成"编译器保证"，把需求说成字段和约束，是让协作变快的最便宜手段。
