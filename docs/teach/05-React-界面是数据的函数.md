# 第 5 章 · React：界面是数据的函数

> 学完你要能回答：**组件、props、state、Hook 各是什么？为什么我改了数据界面就变？**

---

## 5.1 一个公式理解全部

React 的全部思想浓缩成一行：

```
UI = f(state)
界面 = 函数(数据)
```

传统写法（更早的网页）是"**改页面**"：找到那个元素，把它的文字换掉。
React 的写法是"**改数据，然后让 React 根据新数据重新算页面**"。你不碰页面，你只碰数据。

### 一个最小组件

```tsx
function MuscleCard({ name, region }: { name: string; region: string }) {
  return (
    <div className="border p-4">
      <h3>{name}</h3>
      <p>{region}</p>
    </div>
  );
}
```

- 这是一个**函数**，返回一段"长得像 HTML 的代码"（叫 JSX）
- 大括号 `{}` 里可以写 JavaScript 表达式
- 你项目里 `src/features/muscles/MuscleCard.tsx` 就是这种东西，只是更丰富

> **JSX 不是 HTML。** 它会被编译成 JavaScript 函数调用。所以属性叫 `className`（不是 `class`），因为 `class` 是 JS 关键字。

---

## 5.2 组件、props、state 三兄弟

| 名字 | 是什么 | 谁能改 | 类比 |
|---|---|---|---|
| **组件** | 一个返回界面的函数 | — | 一个模具 |
| **props** | 从外面传进来的参数 | **组件自己不能改** | 模具灌进去的料 |
| **state** | 组件自己记住的数据 | 组件自己通过 setter 改 | 模具里的小机关 |

### props（父 → 子，单向流动）

```tsx
<MuscleCard name="胸大肌" region="trunk" />
```

数据**只能从上往下传**。子组件不能反过来改父组件的数据（但它可以调父组件传下来的"回调函数"）。

**为什么单向？** 因为双向数据流会让你不知道"这个值到底是谁改的"。单向流 = 出了问题能一路追回去。

### state（组件自己的记忆）

```tsx
const [query, setQuery] = useState("");
```

- `useState("")` 返回两个东西：当前值 + 修改它的函数
- 调 `setQuery("胸")` **不会**直接改变量，而是"告诉 React：请重新渲染，这次 query 是胸"
- React 重新执行组件函数，返回新的界面

**关键理解**：`query` 在这一次渲染里是**只读快照**。你在同一个函数里连续 `setQuery(a); setQuery(b);`，这一轮看到的 `query` 还是旧值。

---

## 5.3 Hook：React 的"插入口"

Hook 是以 `use` 开头的函数，让你在组件里"接入"React 的能力。

| Hook | 干什么 | 你的项目里 |
|---|---|---|
| `useState` | 记住一个值 | 输入框内容、筛选条件 |
| `useEffect` | 渲染后做副作用（取数据、订阅） | 从 localStorage 读日志 |
| `useCallback` | 缓存函数引用 | 避免子组件无谓重渲染 |
| `useMemo` | 缓存计算结果 | 过滤/排序大列表 |
| `useSyncExternalStore` | 订阅外部数据源 | `useJournalModeGate`（`useJournal.ts:47-50`） |

### Hook 的两条铁律

1. **只能在组件顶层调用**，不能写在 `if`、循环、嵌套函数里
2. **只能在 React 组件或自定义 Hook 里调用**

原因：React 靠"调用顺序"来识别每个 Hook 是谁。你写个 `if` 把某个 Hook 跳过了，后面所有 Hook 全错位——这就是著名的 "Rendered more hooks than during the previous render"。

### 你的项目里最难也最值得学的一个 Hook

`src/features/journal/useJournal.ts:47-50`：

```ts
export function useJournalModeGate() {
  const sync = useSyncExternalStore(subscribeJournalMode, getJournalModeState);
  ...
}
```

`useSyncExternalStore` 是 React 18 引入的"订阅外部状态"官方方案。
它解决什么问题？**模式切换（本地 ↔ 云端）要让所有页面同时知道**。
- 用 `useState` + 事件监听，会有"读到的值和订阅的值不同步"的撕裂问题
- `useSyncExternalStore` 让 React 保证"读的时候一定是最新的"

**你不用会写，但要懂**：当你要订阅"组件之外的东西"（localStorage、全局 store、媒体查询），优先想到它。

---

## 5.4 `useEffect`：新手最容易写错的地方

```tsx
useEffect(() => {
  loadData();
}, []);          // 空数组 = 只在组件第一次出现后跑一次
```

```tsx
useEffect(() => {
  loadData();
}, [mode]);      // mode 变了就重跑
```

### 三个必须知道的坑

**坑 1：依赖数组漏了**
```tsx
useEffect(() => { load(userId); }, []);  // ❌ 用了 userId 却没写进依赖
```
`userId` 变了但 effect 不重跑 → **数据是旧的**。这就是"幽灵 bug"。

**坑 2：异步回调返回后组件已经没了**
```tsx
useEffect(() => {
  let alive = true;
  load().then(data => { if (alive) setData(data); });
  return () => { alive = false; };   // 卸载时标记
}, []);
```
组件卸载了还 `setData`，React 会警告 "state update on unmounted component"。
你项目里 `useJournal.ts:222-235` 的 `useStoredWorkouts` 就是这种**竞态防护**的写法。

**坑 3：`useEffect` 里读不到最新值**
闭包会"抓住"渲染时的旧值。要拿最新值，用 `useRef` 或者把值放进依赖。

> **一句话**：`useEffect` 的依赖数组不是"什么时候跑"，而是"我用了哪些外部值"。**你用了什么就写什么。**

---

## 5.5 服务端组件 vs 客户端组件（React 19 + Next 15 的分水岭）

这是现在学 React **必须懂**的一刀，否则会一直困惑"为什么这个文件不能写 useState"。

| | 服务端组件（Server Component） | 客户端组件（Client Component） |
|---|---|---|
| 默认是哪个 | ✅ 默认 | 要写 `"use client"` |
| 能写 `useState`/`useEffect` 吗 | ❌ 不能 | ✅ 能 |
| 能直接 `await` 取数据吗 | ✅ 能（很方便） | ❌ 不能 |
| 会发送 JS 到浏览器吗 | ❌ 不发送 | ✅ 发送 |
| 你的项目里 | `src/app/**/page.tsx`、`layout.tsx` | `useJournal.ts`、带交互的组件 |

### 为什么这么设计

因为"发到浏览器的 JS 越少，页面越快"。
肌肉知识库的页面**只是展示**，不需要互动 → 服务端渲染好 HTML 直接发，浏览器不用跑 React。
日志页面要输入、要存 localStorage → 必须客户端。

### 你的项目里的经典用法

`src/app/muscles/page.tsx`：

```tsx
export default async function MusclesPage({ searchParams }: Props) {
  const params = await searchParams;   // 服务端可以直接 await
  const muscles = await listMuscles();
  return <div>...</div>;              // 纯展示，零 JS
}
```

同一个文件里，`layout.tsx` 里也有 `"use client"` 的子组件被嵌入——**服务端组件可以包含客户端组件**（反过来不行）。

### 记忆口诀

> **要"动"（state/effect/事件）→ 客户端；要"端菜"（取数据、拼展示）→ 服务端。**

---

## 5.6 列表渲染与 key

```tsx
{muscles.map(m => (
  <MuscleCard key={m.id} name={m.nameZh} />
))}
```

- `map` 把数据数组变成组件数组
- **`key` 不是可选装饰，是 React 用来"认出谁是谁"的身份**。没有 key 或用了 index 当 key，列表增删时会错位（比如删了第一项，输入框里的内容跑到别的项上）

**规则：key 要用稳定唯一 id，不要用数组下标。**

---

## 5.7 事件与表单

```tsx
function SearchBox() {
  const [q, setQ] = useState("");
  return (
    <input
      value={q}                                  // 受控：值来自 state
      onChange={e => setQ(e.target.value)}       // 输入时更新 state
      placeholder="搜索肌肉"
    />
  );
}
```

这叫**受控组件**：输入框显示什么，由 state 决定。
好处：你能校验、能联动、能重置。代价：每次输入都重渲染（对搜索框来说完全不是问题）。

**不推荐**：直接操作 DOM（`document.querySelector`）。那等于放弃了 React 的全部好处。

---

## 5.8 `"use client"` 的边界怎么划

新手常犯：整个页面都加 `"use client"`，图省事。
后果：**所有 JS 都发到浏览器**，首屏变慢，服务端能力全丢。

正确的划法：
```
page.tsx（服务端，取数、拼布局）
  ├── StaticSection（服务端，纯展示）
  └── InteractiveThing（"use client"，只包真正需要交互的那一小块）
```

你项目的 `WorkoutForm.tsx`、`WorkoutDetailPanel.tsx` 就是"小岛式"客户端组件，挂在服务端页面里。

---

## 5.9 你项目里值得抄的 React 模式

### 模式 1：先判断"能不能用"，再渲染
```tsx
if (!ready) return <Skeleton />;   // 数据没到，显示骨架
if (!workouts.length) return <EmptyState />;
return <List items={workouts} />;
```
这叫**四态设计**：加载中 / 空 / 出错 / 有数据。**四个都要画，别只画"有数据"。**

### 模式 2：合并分页结果
`useJournal.ts:93-96` 的 `mergeById` —— 因为翻页时另一台设备可能也写入了新记录，直接拼接会出现重复。
**教训**：任何"分页 + 可并发写入"的场景，都要去重。

### 模式 3：Hook 只做数据，组件只做展示
`useWorkouts()` 返回 `{ data, loading, error, refresh }`，组件拿到就画。
这叫**容器/展示分离**，好处是展示组件可以在测试里随便喂数据。

---

## 5.10 动手练习

**练习 1**：打开 `src/features/muscles/MuscleCard.tsx`，找出：
- 哪些是 props
- 有没有 state
- 有没有 `"use client"`

**练习 2**：在 `/muscles` 页面按 F12 → Elements，搜 `data-testid`，看看测试是怎么"抓住"元素的。

**练习 3（思考）**：如果给肌肉卡片加一个"收藏"按钮（点击变星标、刷新后还在），
这个按钮必须是客户端组件还是服务端？为什么？收藏要存哪？
> 提示：能点击 = 客户端；刷新还在 = 存储（localStorage / 数据库）；两个都要。

---

**本章一句话**：React 让你只改数据不改页面；props 往下流、state 自己记、Hook 是插口、`"use client"` 只包真正需要动的那一小块。
