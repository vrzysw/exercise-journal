# 浅色主题（M4-17，docs/17 #20）

> 一句话：**只换 token，不换组件**。深色是主色，浅色是一套等价的 token 覆盖。

## 1. 为什么这件事现在才做

`docs/17` #20 一直是「可做但最大的一件」：它不是改个颜色，而是

- 现有 40+ 处 `rgb(var(--x))` 要在浅底上**重新验对比度**；
- 20 个页面要逐页过 axe（门槛在 M4-13 已收紧到 `moderate`）；
- 首帧不能闪（否则用户会看到「先深后浅」的一下）。

工作量约等于 M4-13 整批，所以一直排在这一批的最后。

## 2. 怎么做的

| 位置 | 做什么 |
|---|---|
| `src/app/globals.css` | 新增 `[data-theme="light"] { … }`，只覆盖 10 个颜色 token（连同 `color-scheme: light`） |
| `src/app/layout.tsx` | `<head>` 里一段**同步**内联脚本：读 `localStorage["exercise.theme"]`，没有就跟随 `prefers-color-scheme`，直接把 `data-theme` 写到 `<html>` |
| `src/components/shell/ThemeToggle.tsx` | 右上角的「浅/深」按钮：切换时写 `dataset.theme` + localStorage；存不上也不报错（只是下次回到默认） |
| `tests/e2e/theme.spec.ts` | 三条：默认跟随系统 / 点击后记住 / **浅色下三页无 critical-serious-moderate 障碍** |

## 3. 浅色 token 的取值与对比度

按 WCAG AA（正文 4.5:1）算过的值：

| token | 深色 | 浅色 | 浅底对比度 |
|---|---|---|---|
| `--bg` | `11 11 12` | `250 250 248` | — |
| `--surface` | `21 21 23` | `255 255 255` | — |
| `--line` | `42 42 46` | `214 214 210` | —（非文字） |
| `--text` | `242 242 243` | `24 24 26` | ≈ 17.2:1 |
| `--muted` | `154 154 162` | `94 94 100` | ≈ 6.2:1 |
| `--accent` | `255 90 31` | `179 58 12` | ≈ 5.7:1 |
| `--accent-ink` | `11 11 12` | `255 255 255` | 白字在强调色上 ≈ 5.9:1 |
| `--danger` | `255 107 107` | `161 27 27` | ≈ 7.5:1 |
| `--warn` | `255 196 87` | `122 78 0` | ≈ 6.9:1 |

**关键一条**：深色里的「亮橙」在白底上只有 3:1 上下，直接用会立刻红。浅色必须把 `--accent` 压暗（`179 58 12`），
而 `--accent-ink`（强调色上的字）要反过来从「近黑」变「纯白」。

## 4. 坑

1. **首帧闪**：把主题做成「客户端组件里 `useEffect` 设置」必闪。必须放在 `<head>` 的同步脚本里。
2. **`suppressHydrationWarning`**：内联脚本改了 `<html>` 的属性，服务端渲染的 HTML 里没有 `data-theme`，
   React 会报 hydration 不一致——`<html>` 上加 `suppressHydrationWarning` 是这里的正解。
3. **`aria-label` 与可见文字不一致**（顺手修掉的老 bug）：训练列表的「详情 →」原本带
   `aria-label="查看 下肢 · 蹲"`，可见文字却是「详情 →」，触发 WCAG 2.5.3 `label-content-name-mismatch`。
   浅色扫描第一次就把这条照出来了（见 §6）。修法：去掉 `aria-label`，靠行首 `<th scope="row">` 提供上下文。
4. **别在组件里写死颜色**：新写的任何东西都用 token（`bg-surface`、`text-muted`、`border-line`），
   写死 `#fff` 之类的会在浅色下变成白底白字。

## 5. 不做的事

- **不跟随系统自动切换**：用户点过一次就尊重用户的选择，不因为系统变了又跳回去（测试里钉住了）。
- **不做「跟随系统」三态开关**：两态（浅/深）已经够用，三态会让人猜「自动」到底指什么。
- **不动深色**：深色是主色，这一轮一个像素都没改。

## 6. 验收

- `tests/e2e/theme.spec.ts` 3 条：默认跟随系统、点击后记住并在刷新/系统变化后保持、浅色下三页 axe 无阻断。
- `tests/e2e/a11y.spec.ts` 12 条（深色）继续全绿——证明换 token 没伤到深色。
- 截图：`.shots/m4-17/home-light-{1440,390}.png`、`progress-light-{1440,390}.png`，两档 `overflow=0`。
