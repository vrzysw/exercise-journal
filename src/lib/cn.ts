type ClassValue = string | number | null | undefined | false;

/** 极简 classnames，避免引入 clsx 依赖 */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}
