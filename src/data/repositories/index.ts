/**
 * 仓储层唯一出口。
 * 页面只能 `import { ... } from "@/data/repositories"`，
 * 直接 import "@/data/mock" 属于违规（一期靠约定，二期可以加 eslint 规则卡死）。
 */
export * from "./muscles";
export * from "./equipment";
export * from "./exercises";
export * from "./nutrition";
export * from "./journal";
