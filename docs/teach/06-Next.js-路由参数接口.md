# 第 6 章 · Next.js：路由、参数、接口

> 学完你要能回答：**为什么加个文件就有个网址？URL 里那个 `?region=trunk` 怎么变成页面的数据？接口（API）又是怎么写的？**

---

## 6.1 文件即路由

Next.js App Router 的核心规则一句话：**目录结构 = 网址结构**。

```
src/app/
├── layout.tsx                 → 所有页面的外壳（导航、页脚）
├── page.tsx                   → 网址 "/" 首页
├── muscles/
│   ├── page.tsx               → "/muscles"
│   └── [slug]/
│       └── page.tsx           → "/muscles/pectoralis-major"（动态段）
├── journal/
│   └── page.tsx               → "/journal"
└── api/
    └── health/
        └── route.ts           → "/api/health"（接口，不是页面）
```

| 文件名 | 含义 |
|---|---|
| `page.tsx` | 一个**页面**（能被人访问） |
| `layout.tsx` | 共享外壳，**不会重新挂载**（切页面时导航栏不闪） |
| `route.ts` | 一个 **API 接口**（返回 JSON，不是 HTML） |
| `[slug]` | 动态段：一层变化的值 |
| `(group)` | 分组目录，**不进入 URL**（只用来组织代码） |
| `not-found.tsx` | 这一段路 404 时显示什么 |

**你项目有 29 个路由**，全部按这个规则排布。你打开 `src/app/` 目录看一眼，网址表就全出来了。

### 动态段怎么取值

```tsx
// src/app/muscles/[slug]/page.tsx
export default async function Page({ params }: Props) {
  const { slug } = await params;        // Next 15：params 是 Promise
  const muscle = getMuscleBySlug(slug);
  if (!muscle) notFound();              // 不存在 → 显示 404 页
}
```

`await params` 是 Next 15 的新写法（14 及以前是同步的）。
**为什么改成 Promise**：为将来的"流式渲染 / 部分预渲染"铺路，让框架能在还没完全确定参数时就开始渲染。

---

## 6.2 查询参数（query）：可分享的状态

`/muscles?region=trunk&group=chest` 里的 `?region=trunk` 就是查询参数。

```tsx
export default async function MusclesPage({ searchParams }: Props) {
  const params = await searchParams;
  const region = isRegion(params.region) ? params.region : undefined;
  ...
}
```

### 为什么用户筛选要放 URL 里，而不是只放组件 state

这是新手最容易忽略的一课。三种存法对比：

| 存哪 | 刷新后还在吗 | 能分享给别人吗 | 能后退吗 |
|---|---|---|---|
| 组件 `useState` | ❌ 没了 | ❌ | ❌ |
| **URL query** | ✅ | ✅ | ✅ |
| localStorage | ✅ | ❌（在别人电脑上） | ❌ |

**规则：凡是"用户希望下次还能看到 / 想发给别人"的状态，放 URL。**

你的项目还多做了一件事（`page.tsx:34-38`）：**校验 URL 参数**。

```ts
function isRegion(v: string | undefined): v is Region { ... }
```

用户手改 URL 成 `?region=xxx`，页面**忽略非法值**而不是崩掉或 404。
这叫**对用户输入保持宽容**——URL 是用户能直接编辑的，永远不能信任。

---

## 6.3 `next/link`：为什么不用 `<a>`

```tsx
import Link from "next/link";
<Link href="/muscles/pectoralis-major">胸大肌</Link>
```

用 `<a>` 会**整页刷新**（白屏一下、重新下载全部 JS）。
`<Link>` 会**客户端跳转**：只换内容区，导航栏不动，还能预加载（鼠标悬停时提前拉下一页）。

**体验差别巨大**，这是"网站感觉快"的关键之一。

同理，图片要用 `next/image`（你项目里 `@next/next/no-img-element` 是 error 级禁止 `<img>`）：
- 自动按屏幕尺寸给合适的图
- 自动转 WebP/AVIF
- 懒加载（滚到才加载）

---

## 6.4 `layout.tsx`：外壳只渲染一次

`src/app/layout.tsx` 是所有页面的外层。它负责：

- `<html lang="zh-CN">`、`<body>` 的属性
- 全局 CSS 引入
- 导航栏、页脚
- **metadata**（`<title>`、描述，给搜索引擎看）
- 防止主题闪白的脚本（第 7 章讲）

```tsx
export const metadata: Metadata = {
  title: { default: "EXERCISE · 健身知识原型", template: "%s · EXERCISE" },
  ...
};
```

`template: "%s · EXERCISE"` 的意思是：子页面只要写自己的标题，会自动拼上后缀。
`/muscles` 页写 `title: "肌肉"` → 浏览器标签显示"肌肉 · EXERCISE"。这叫**约定优于配置**（少写重复）。

**为什么 metadata 重要**：微信/推特分享链接时显示的标题和摘要，搜索引擎的收录，全看这里。很多人做网站只顾页面，忘了这一层。

---

## 6.5 API 接口（`route.ts`）

页面返回 HTML，接口返回数据（JSON）。

```ts
// src/app/api/health/route.ts
export async function GET() {
  return Response.json({ ok: true, build: process.env.NEXT_PUBLIC_BUILD_ID });
}
```

- 函数名 = HTTP 方法：`GET` / `POST` / `PUT` / `DELETE`
- 返回 `Response.json(...)`
- 访问 `http://localhost:3000/api/health` 就能看到

### 什么时候真的需要一个接口

| 场景 | 要不要接口 |
|---|---|
| 页面展示数据 | 不用，服务端组件直接 `await` 取数 |
| 浏览器要发数据给服务器（表单提交、同步） | 要 |
| 别的系统要调你的数据 | 要 |
| 需要密钥、不能让浏览器知道的逻辑 | 要（密钥只放服务端） |

**你项目里有 `/api/health`、`/api/bench` 等接口**，主要用于监控和压测，而不是给页面取数。

### 一个重要安全概念

`NEXT_PUBLIC_` 开头的环境变量**会被打包进浏览器代码，所有人都能看到**。
所以：
- `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY` → 可以公开（publishable key 本来就设计成公开）
- `sb_secret_` / `service_role` key → **绝对不能加 `NEXT_PUBLIC_`**，它能绕过所有权限

**记住**：前端代码是公开的，永远假设有人在看。安全靠服务端（第 9 章的 RLS）。

---

## 6.6 静态生成 vs 动态：Next 怎么决定

默认情况下，Next 15 会尽量把页面**在构建时生成**（SSG）。
一旦页面用了这些东西，就变成**每次请求现算**（动态）：

| 用了什么 | 后果 |
|---|---|
| `cookies()` / `headers()` | 动态（要看这次请求的 cookie） |
| `searchParams` | 不算严格动态，但同一路径的不同 query 各生成一份 |
| 数据库实时数据 | 你要主动 `export const revalidate = 0` |

你的肌肉知识库（静态 mock）→ **构建时生成**，所以特别快，还能被 CDN 缓存。
这是"知识库"类网站的最优形态：数据不常变，一次生成，全球分发。

---

## 6.7 `middleware.ts`：请求的"门卫"

你项目根目录有 `middleware.ts`。它跑在**每个请求到达页面之前**，能做：
- 重定向（未登录 → 去登录页）
- 改写路径
- 加响应头（安全头）
- 基于地理位置分流

**注意**：middleware 里不能查数据库（它跑在边缘节点，要快）。它只适合做"轻量判断"。
你项目的登录态判断就是在这里和 Supabase 的 cookie 一起完成的（第 9 章）。

---

## 6.8 页面的"四态"

一个页面不是只有"正常"一种状态。专业的做法是四个都画：

| 状态 | 用户看到什么 | 你的项目里 |
|---|---|---|
| 加载中 | 骨架屏 / 灰块 | `loading.tsx` 或 skeleton 组件 |
| 空 | "还没有记录，去记一条" | EmptyState 组件 |
| 出错 | "加载失败，点这里重试" | `error.tsx` |
| 有数据 | 正常内容 | 正常渲染 |

**新手容易只画第 4 种**，结果测试时网络一慢就白屏。
你项目里 `src/app/` 下有 `not-found.tsx`、`error.tsx`、`loading.tsx`——这不是多余，这是产品完整度。

---

## 6.9 路由常量：别手写字符串

`src/lib/routes.ts` 集中定义路径：

```ts
export const ROUTES = {
  muscles: "/muscles",
  muscle: (slug: string) => `/muscles/${slug}`,
  ...
} as const;
```

好处：改路径只改一处；编辑器能跳转；拼错会报类型错误。
**这是团队协作里非常值钱的小习惯。**

---

## 6.10 一次完整请求的代码路径（串起来）

访问 `/muscles?region=trunk`：

```
1. middleware.ts           → 检查（安全头 / 登录态），放行
2. src/app/layout.tsx      → 外壳 + metadata + 主题脚本
3. src/app/muscles/page.tsx→ await searchParams（拿到 region=trunk）
                           → isRegion 校验
                           → await listMuscles()（repositories）
                           → groupByMuscleGroup 分组
4. 组件渲染               → MuscleCard 等（纯展示）
5. 返回 HTML              → 浏览器显示（此时页面文字已在 HTML 里）
6. 客户端组件水合         → 交互生效
```

**每一步都有明确职责**，这就是第 3 章说的"边界"在实际运行时的样子。

---

## 6.11 动手练习

**练习 1**：在浏览器里访问这几个地址，观察页面变化：
- `/muscles`
- `/muscles?region=trunk`
- `/muscles?region=trunk&group=chest`
- `/muscles?region=abc`（非法值 —— 应该被忽略，页面正常）
- `/muscles/pectoralis-major`
- `/muscles/not-exist`（应该 404）

**练习 2**：访问 `/api/health`，看返回的 JSON。

**练习 3**：打开 `src/app/` 目录，自己画一张"目录 → 网址"对照表。

---

**本章一句话**：目录结构就是网址；能用 URL 表达的状态放 URL；外壳（layout）只渲染一次；页面要画四种状态；前端代码永远公开，秘密只能放服务端。
