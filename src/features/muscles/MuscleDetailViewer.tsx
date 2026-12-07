"use client";

import { useRouter } from "next/navigation";
import type { AtlasMuscleVM } from "@/components/atlas/atlas-views.data";
import { ROUTES } from "@/lib/routes";
import { MuscleAtlas3D } from "./MuscleAtlas3D";

/**
 * 肌肉详情页里的嵌入式解剖台。
 *
 * 和 `/muscles/atlas` 整页版的区别只有一个：选中的肌肉换成「跳到它的详情页」，
 * 不写地址栏（嵌入模式交给外部处理选中）。这样详情页之间可以互相跳，
 * 又不会在详情页上叠一层 `?focus=` 参数。
 */
export function MuscleDetailViewer({
  muscles,
  slug,
}: {
  muscles: readonly AtlasMuscleVM[];
  slug: string;
}) {
  const router = useRouter();

  return (
    <MuscleAtlas3D
      muscles={muscles}
      selectedSlug={slug}
      keepBodyInFrame
      height="clamp(360px, 52vh, 560px)"
      className="mx-auto w-full max-w-[640px]"
      onSelect={(next) => {
        if (next && next !== slug) router.push(ROUTES.muscle(next));
      }}
    />
  );
}
