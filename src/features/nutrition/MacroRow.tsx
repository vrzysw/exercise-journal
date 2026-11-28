import type { MacroPer100g } from "@/domain";

/**
 * 宏量营养素一行。
 *
 * 为什么单独抽出来：食物卡片、餐食详情、餐食合计三处都要显示同一组数，
 * 三处各写一遍必然会漂移（有的地方保留一位小数、有的取整），到时候对不上账。
 *
 * 显示顺序固定为 kcal → 蛋白 → 碳水 → 脂肪 → 纤维：
 * 训练者的读法就是先看热量再看蛋白，不要按字母排。
 */
export function MacroRow({
  macros,
  unit = "g",
  dense = false,
  className,
}: {
  macros: MacroPer100g;
  /** 为 true 时标签显示"每 100g"，否则不显示（用在合计行） */
  unit?: "g" | null;
  dense?: boolean;
  className?: string;
}) {
  const items: { label: string; value: number | null; suffix: string }[] = [
    { label: "kcal", value: macros.kcal, suffix: "" },
    { label: "蛋白", value: macros.proteinG, suffix: "g" },
    { label: "碳水", value: macros.carbG, suffix: "g" },
    { label: "脂肪", value: macros.fatG, suffix: "g" },
    { label: "纤维", value: macros.fiberG ?? null, suffix: "g" },
  ];

  return (
    <dl
      className={[
        "flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono",
        dense ? "text-[10px]" : "text-[11px]",
        className ?? "",
      ].join(" ")}
    >
      {items.map((it) => (
        <div key={it.label} className="flex items-baseline gap-1">
          <dt className="text-muted">{it.label}</dt>
          <dd className="text-ink">
            {it.value === null ? "—" : it.value}
            {it.value === null ? "" : it.suffix}
          </dd>
        </div>
      ))}
      {/* <dl> 里只允许 dt/dd（包一层 div 也一样，axe: only-dlitems）。
          单位不是"术语:值"的一对，所以给个视觉隐藏的 dt 说明，dd 放单位本身。
          读屏念「每 100 克」，屏幕上仍是紧凑的「/ 100g」：两者都在 dd 里会念成
          「每 100 克 / 100g」，所以可见的那半标 aria-hidden。 */}
      {unit === "g" && (
        <div className="whitespace-nowrap">
          <dt className="sr-only">每 100 克</dt>
          <dd className="text-muted" aria-hidden="true">
            / 100g
          </dd>
        </div>
      )}
    </dl>
  );
}
