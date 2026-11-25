import type { ReactElement } from "react";
import type { EquipmentForm } from "@/domain";

/**
 * 器械形态图标（13 种 `EquipmentForm`）。
 *
 * 统一的画法纪律：一条 `currentColor` 描边、不超过 2px 粗细、不用填充色块。
 * 这样在深色底上能直接拿 `text-muted` / `text-accent` 上色，
 * 也让卡片里的图标不会抢走标题的注意力。
 */
const FORM_LABELS: Record<EquipmentForm, string> = {
  barbell: "杠铃",
  dumbbell: "哑铃",
  kettlebell: "壶铃",
  rack: "架子",
  cable: "绳索/滑轮",
  "plate-loaded": "挂片式",
  selectorized: "插销式",
  bench: "凳",
  band: "弹力带",
  "machine-cardio": "有氧机",
  box: "跳箱/台阶",
  mat: "垫子",
  accessory: "配件",
};

export type EquipmentGlyphProps = {
  form: EquipmentForm;
  size?: number;
  decorative?: boolean;
  className?: string;
};

export function EquipmentGlyph({ form, size, decorative, className }: EquipmentGlyphProps) {
  const label = `器械形态：${FORM_LABELS[form]}`;
  const width = size ?? 48;
  const height = Math.round((width / 48) * 36);

  return (
    <svg
      viewBox="0 0 48 36"
      width={width}
      height={height}
      className={className}
      data-atlas="equipment-glyph"
      data-form={form}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(decorative
        ? { "aria-hidden": true as const, focusable: "false" as const }
        : { role: "img" as const, "aria-label": label })}
    >
      {!decorative && <title>{label}</title>}
      {SHAPES[form]}
    </svg>
  );
}

const SHAPES: Record<EquipmentForm, ReactElement> = {
  barbell: (
    <g>
      <line x1="8" y1="18" x2="40" y2="18" />
      <rect x="6" y="10" width="4" height="16" />
      <rect x="38" y="10" width="4" height="16" />
      <line x1="13" y1="13" x2="13" y2="23" />
      <line x1="35" y1="13" x2="35" y2="23" />
    </g>
  ),
  dumbbell: (
    <g>
      <line x1="16" y1="18" x2="32" y2="18" />
      <rect x="10" y="12" width="5" height="12" />
      <rect x="33" y="12" width="5" height="12" />
    </g>
  ),
  kettlebell: (
    <g>
      <path d="M19 14c0-5 10-5 10 0" />
      <circle cx="24" cy="23" r="7.5" />
    </g>
  ),
  rack: (
    <g>
      <line x1="13" y1="6" x2="13" y2="32" />
      <line x1="35" y1="6" x2="35" y2="32" />
      <line x1="11" y1="9" x2="37" y2="9" />
      <line x1="9" y1="30" x2="39" y2="30" />
    </g>
  ),
  cable: (
    <g>
      <circle cx="24" cy="8" r="3.2" />
      <line x1="24" y1="11" x2="24" y2="22" />
      <rect x="17" y="22" width="14" height="4" rx="2" />
    </g>
  ),
  "plate-loaded": (
    <g>
      <rect x="12" y="7" width="24" height="22" rx="2" />
      <circle cx="18" cy="18" r="5" />
      <circle cx="30" cy="18" r="5" />
    </g>
  ),
  selectorized: (
    <g>
      <rect x="12" y="6" width="24" height="24" rx="2" />
      <line x1="16" y1="12" x2="26" y2="12" />
      <line x1="16" y1="17" x2="26" y2="17" />
      <line x1="16" y1="22" x2="26" y2="22" />
      <line x1="16" y1="27" x2="26" y2="27" />
      <line x1="32" y1="14" x2="32" y2="24" />
    </g>
  ),
  bench: (
    <g>
      <rect x="8" y="14" width="32" height="5" rx="2" />
      <line x1="14" y1="19" x2="12" y2="30" />
      <line x1="34" y1="19" x2="36" y2="30" />
    </g>
  ),
  band: (
    <g>
      <path d="M8 20c4-8 8 8 12 0s8 8 12 0" />
      <path d="M8 26c4-8 8 8 12 0s8 8 12 0" opacity="0.6" />
    </g>
  ),
  "machine-cardio": (
    <g>
      <path d="M10 26l6-12h20l-4 12z" />
      <line x1="16" y1="14" x2="14" y2="8" />
      <line x1="14" y1="8" x2="20" y2="8" />
    </g>
  ),
  box: (
    <g>
      <path d="M14 14l10-5 10 5v10l-10 5-10-5z" />
      <path d="M14 14l10 5 10-5" />
      <line x1="24" y1="19" x2="24" y2="29" />
    </g>
  ),
  mat: (
    <g>
      <rect x="12" y="15" width="24" height="7" rx="2" />
      <circle cx="12" cy="18.5" r="3.5" />
    </g>
  ),
  accessory: (
    <g>
      <circle cx="18" cy="18" r="6" />
      <circle cx="18" cy="18" r="2" />
      <line x1="30" y1="12" x2="30" y2="24" />
      <line x1="34" y1="14" x2="34" y2="22" />
    </g>
  ),
};
