// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Next 15 的 eslint-config-next 仍是 eslintrc 格式（`extends: [...]`），
// ESLint 9 flat config 用 FlatCompat 桥接；到 Next 16 原生 flat 后可删掉这段。
const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

/**
 * 分层护栏。
 *
 * 阶段一把"三层抗震"写进了目录，但规则只活在注释里——注释拦不住任何人。
 * 这里把三条最容易破的边界做成会红的规则：
 *
 *  1. domain 层是纯类型与纯函数，禁 React / Next / 上层 / 数据层。
 *     理由：domain 一旦能 import 组件，"改模型不碰 UI"就变成谎话。
 *  2. 视图层（app / features / components）禁直接读 mock，只能走 repositories。
 *     理由：这条边界是将来换 Supabase 时唯一不用重写页面的原因。
 *  3. features 之间只能从对方的 index.ts 进入，禁子路径。
 *     理由：允许子路径等于允许绕过模块出口，模块边界随即失效。
 *     （feature 内部互相引用请用相对路径 `./Xxx`，这是允许的。）
 */

const MOCK_MESSAGE =
  "不要直接读 mock。页面/组件只通过 @/data/repositories 取数——换后端时这一层是唯一要改的地方。";
const FEATURE_SUBPATH_MESSAGE =
  "跨模块只允许从对方 index.ts 进入（@/features/xxx），不要引子路径；同一模块内部请用相对路径 ./Xxx。";

export default tseslint.config(
  {
    ignores: [
      ".next/**",
      // e2e 的独立构建目录（playwright.config.ts 的 NEXT_DIST_DIR）：产物也是压缩过的 JS，
      // 漏掉它会让 `npm run lint` 去 lint 构建结果，报一堆 require()/表达式错误。
      ".next-e2e/**",
      "node_modules/**",
      ".shots/**",
      ".cache/**",
      "out/**",
      // 并行 agent 的 worktree 是独立 checkout，各自跑自己的 lint
      ".agents/**",
      // 第三方 Draco 解码器（three 原样拷过来，压缩过的 JS，不该按我们的规范审）
      "public/models/draco/**",
      "next-env.d.ts",
      "eslint.config.mjs",
      // 体检脚本是 .mjs，用的是另一种语言习惯（无类型），单独对待
      "scripts/**",
    ],
  },

  // ④ Next 官方插件规则（@next/next + react + react-hooks + jsx-a11y + import）。
  //    只取 core-web-vitals，不叠 next/typescript —— 后者会再注册一份 @typescript-eslint，
  //    与上面的 typescript-eslint 包撞名字，ESLint 9 会直接报 "Cannot redefine plugin"。
  ...compat.extends("next/core-web-vitals"),

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    languageOptions: {
      parserOptions: { ecmaVersion: "latest", sourceType: "module" },
    },
    rules: {
      // 未使用变量：允许以 _ 开头显式表示"我就是要扔掉它"
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" },
      ],
      // 原型期允许显式 any，但必须自己写出来（不许隐式 any 混过去）
      "@typescript-eslint/no-explicit-any": "off",
    },
  },

  // ① domain 层：纯类型与纯函数
  {
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "react", message: "domain 层不得依赖 React。" },
            { name: "react-dom", message: "domain 层不得依赖 React。" },
          ],
          patterns: [
            { group: ["next", "next/*"], message: "domain 层不得依赖 Next。" },
            {
              group: ["@/app/*", "@/features/*", "@/components/*", "@/data/*"],
              message: "domain 层不得反向依赖数据层或视图层（依赖只能朝内）。",
            },
          ],
        },
      ],
    },
  },

  // ② 视图层：禁直接读 mock
  {
    files: ["src/app/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [{ group: ["@/data/mock", "@/data/mock/*"], message: MOCK_MESSAGE }],
        },
      ],
    },
  },

  // ③ features 之间只走 index.ts
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/data/mock", "@/data/mock/*"], message: MOCK_MESSAGE },
            { group: ["@/features/*/*"], message: FEATURE_SUBPATH_MESSAGE },
          ],
        },
      ],
    },
  },

  // ⑤ Next 的 no-img-element 官方默认只是 warning——warning 不拦人，等于没有这条规则。
  //    本阶段视觉一律自绘 SVG，不打算引 next/image 的远程图配置，所以直接升成 error。
  //    （no-html-link-for-pages / no-sync-scripts 在 core-web-vitals 里本来就是 error。）
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "@next/next/no-img-element": "error",
    },
  },
);
