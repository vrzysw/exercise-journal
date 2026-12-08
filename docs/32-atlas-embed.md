# 三维肌肉解剖台：接入契约（M9-14）

这份文档写给「以后要把解剖台放进别的页面」的人（动作库、器械百科、个人记录、训练计划）。
读完你应该能回答三件事：怎么嵌、怎么控、怎么在肌肉旁边挂东西。

## 1. 一句话现状

`/muscles/atlas` 的三维区现在只渲染**60 块浅层肌肉**，没有人体皮肤、没有衣服、没有眼睛头发。
模型 1.20 MB（Draco），22.9 万三角面，带 22 根骨骼（骨骼暂时不驱动 UI，见 §7）。

## 2. 组件接口

```tsx
import { MuscleAtlas3D } from "@/features/muscles";

<MuscleAtlas3D
  muscles={items}                 // AtlasMuscleVM[]，来自 listMuscles()
  selectedSlug={selectedSlug}     // 单块高亮；null 表示没有选中
  highlightSlugs={groupSlugs}     // 整组高亮；selectedSlug 优先
  onSelect={(slug) => {}}         // 给了就不写地址栏，交给调用方
  height="clamp(360px, 46vh, 520px)"  // 嵌入时的容器高度
  className="rounded-lg"
/>
```

| prop | 类型 | 说明 |
| --- | --- | --- |
| `muscles` | `readonly AtlasMuscleVM[]` | 必须覆盖模型里的全部 slug，否则悬停拿不到中文名 |
| `selectedSlug` | `string \| null` | 单块高亮 + 镜头推到该肌肉 |
| `highlightSlugs` | `readonly string[] \| null` | 整组高亮，不推镜头；与 `selectedSlug` 同时给时以单块为准 |
| `onSelect` | `(slug: string \| null) => void` | 嵌入模式：点击肌肉/点「清除选中」都走它，不碰 `next/navigation` |
| `height` | `string` | 默认 `clamp(460px, 74vh, 780px)`；侧栏嵌入建议 `360px`–`520px` |
| `keepBodyInFrame` | `boolean` | 默认 `false`；`true` 时选中只换高亮、不把镜头推近，保留整副人体（详情页用） |
| `className` | `string` | 外层附加类名（边框、圆角、外边距） |

组件自己负责：进入视口才加载 GLB、加载进度、无 WebGL 兜底、悬停名牌、视角按钮、自转/复位/全屏、
`data-atlas-3d-*` 调试属性。**它不负责**取数据、不负责路由、不负责周边信息卡。

## 3. 选中状态：一个 slug，两种来源

整页版把状态放在 URL：

- `?focus=<slug>` —— 单块（例：`?focus=latissimus-dorsi`）
- `?group=<groupId>` —— 整组（例：`?group=back`，groupId 见 `MUSCLE_GROUPS`）
- 两者互斥；搜索框、三视图、3D、信息卡都读同一个参数，所以「在 3D 上点一下」= 「改地址栏」= 「左侧信息卡刷新」。

嵌入版建议用 `onSelect` 接自己的 React state，别再叠一层 URL：

```tsx
const [focus, setFocus] = useState<string | null>(null);
<MuscleAtlas3D muscles={items} selectedSlug={focus} onSelect={setFocus} height="420px" />
```

需要「动作 → 肌肉」联动时，外部只需要把 `selectedSlug` 设成动作的主发力肌肉
（`exercise.primaryMuscles[0].slug`），解剖台会自己推镜头并高亮。

## 4. 引擎接口（不经过 React 时）

`atlas-3d-engine.ts` 只依赖一个 DOM 容器，不进首屏 bundle：

```ts
const engine = await createAtlasEngine({
  container,                 // HTMLElement
  muscles,                   // slug → 名字/分组，用于悬停
  zoom,                      // 屏幕在视野里吗（可选）
  onReady, onError, onProgress, onHover, onPick,
});

engine.setFocus("pectoralis-major", { animate: true });
engine.setHighlight(["latissimus-dorsi", "trapezius"]); // 整组
engine.setView("back");    // front | back | left | right
engine.setMode();          // M9-14 起只剩肌肉层，保留空实现兼容旧调用
engine.reset();            // 回到全身、清空选中
engine.setAutoRotate(true);
engine.project("pectoralis-major"); // → { x, y, visible }，屏幕坐标（CSS px）
engine.getBounds("pectoralis-major"); // → Box3（米制、y 向上）
engine.listBones();        // 22 根骨骼名（见 §7）
engine.dispose();          // 卸载时必须调，释放 WebGL/DRACO/贴图
```

`project()` / `getBounds()` 就是给「在肌肉旁边挂 HTML 标签」准备的：
拿 `project()` 的坐标绝对定位一个 `div`，每帧/每次相机变化时重算即可。

## 5. 资产与节点约定

- 文件：`public/models/muscles.glb`（Draco）+ `public/models/muscles-nodes.json`（sidecar）
- 解码器：`public/models/draco/`（three 自带的三个文件，别删）
- 节点名 = 数据里的 slug（`latissimus-dorsi`、`pectoralis-major`…），一个 slug 可能对应左右两块网格，按名字归一化后再合并
- 坐标系：米制、Y 轴向上、脚底 `y=0`、正面朝 `+Z`
- 重新生成（Blender 4.5 便携版 + Z-Anatomy 4.5 源文件）：

```powershell
& ".cache\blender\bin\blender-4.5.15-windows-x64\blender.exe" -b `
  ".cache\blender\z-anatomy\Z-Anatomy\Startup.blend" `
  --python scripts\atlas-export-v3.py -- `
  --mapping scripts\atlas-map.json --out .cache\blender\out\muscles.glb `
  --no-body --rig --max-tris 4000
```

`--no-body` 就是「不要人体外壳」；去掉它才会导出 BodySurface/短裤/眼睛等节点。

## 6. 性能与预算

- 首屏不下载 GLB：`IntersectionObserver(threshold: 0.01)` 才触发，手机端 e2e 有断言
- 预算：`budgets.json` 的 `atlasAssetMb: 4`；当前 1.20 MB
- 相机、灯光、环境贴图全在引擎里建，组件卸载会 dispose；同一页面挂两个解剖台会各建一个 WebGL 上下文，不建议超过两个

## 7. 已知边界（别当成 bug 修错方向）

- **没有皮肤层**：这是 2026-12-07 的明确决定，只留肌肉；需要「人形轮廓」时请找别的手段（例如半透明剪影），不要恢复 BodySurface。
- **骨骼不驱动 UI**：22 根骨骼已经导出、`setPose()` 也能动，但这套 242 块拼出来的外壳没有可靠权重；
  试过 bone-heat、距离权重、平滑三种方案，关节处都会撕。**动作演示先别开**，等换一套完整蒙皮人体再说。
- **悬停仅桌面**：触摸设备不触发 hover，选中仍可用（点按）。
- **DPR 上限 2**：4K 屏上不会按 3x 渲染，避免掉帧。

## 8. 已经接入的地方

- `/muscles/atlas`（整页版，URL 状态）
- `/muscles/[slug]`（详情页嵌入版，`MuscleDetailViewer`；`onSelect` 跳对应肌肉详情页，不写地址栏；滚动进视口才下载 GLB）
- `/muscles` 列表卡片：静态 3D 截图（`public/muscles/thumbs/<slug>.jpg`，208×256、4–6 KB/张），由 `scripts/shoot-muscle-thumbs.mjs` 用 Playwright + 本机 Edge 一次性截取；`loading="lazy"` + `alt="<名字> 在人体上的位置"`。
  - **取景靠解剖台自己的 `?focus=` 机位**：工具条的「正面/背面」按钮点了只改 `aria-pressed`、相机不动（拖拽才会转），所以脚本不依赖按钮；个别肌肉的机位可能不理想，重拍时先看 `?focus=<slug>` 的默认视角。
  - 缩略图是**截图**不是模型：列表页不要塞 `<MuscleAtlas3D>`，一张图 ≈ 0.005 MB，一个 1.2 MB 的 GLB 不可比。
- 其余页面接入时，请复用 `MUSCLE_GROUPS` / `AtlasMuscleVM` / `listMuscles()`，不要另起一套 slug。
