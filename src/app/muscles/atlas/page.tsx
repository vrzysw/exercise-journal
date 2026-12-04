import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import type { AtlasMuscleVM } from "@/components/atlas/atlas-views.data";
import { MuscleAtlas3D, MuscleAtlasViewer, MuscleSearch } from "@/features/muscles";
import { LAYER_LABELS, MUSCLE_GROUPS, REGION_LABELS } from "@/domain";
import { listExercises, listMuscles } from "@/data/repositories";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "肌肉图谱",
  description:
    "在可旋转的三维人体上查肌肉：皮肤、透视、肌肉三种看法，单块肌肉高亮，选中后联动动作与位置示意。",
};

type SearchParams = { focus?: string | string[]; group?: string | string[] };

const MAX_TOP_EXERCISES = 3;

/** 每块肌肉的主发力动作（primary 在前 3 条）——服务端算好，客户端只渲染。 */
function buildTopExercisesByMuscle(
  exercises: Awaited<ReturnType<typeof listExercises>>,
): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const exercise of exercises) {
    for (const muscleId of exercise.primaryMuscleIds) {
      const names = map.get(muscleId) ?? [];
      if (names.length < MAX_TOP_EXERCISES && !names.includes(exercise.nameZh)) {
        names.push(exercise.nameZh);
      }
      map.set(muscleId, names);
    }
  }
  return map;
}

export default async function MuscleAtlasPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // 取数只走 repositories；三件事互不依赖，并行拿。
  const [sp, muscles, exercises] = await Promise.all([
    searchParams,
    listMuscles(),
    listExercises(),
  ]);

  const topExercisesByMuscle = buildTopExercisesByMuscle(exercises);

  // 只把短字段交给客户端：origin / insertion / innervation 这些长文本留在详情页。
  const items: AtlasMuscleVM[] = muscles.map((muscle) => ({
    id: muscle.id,
    slug: muscle.slug,
    nameZh: muscle.nameZh,
    nameEn: muscle.nameEn,
    latinName: muscle.latinName,
    region: muscle.region,
    group: muscle.group,
    layer: muscle.layer,
    primaryFunction: muscle.functions[0] ?? "",
    topExercises: topExercisesByMuscle.get(muscle.id) ?? [],
  }));

  // URL 是不可信输入：不匹配任何 slug 就当作没选（不 404）。
  const focus = typeof sp.focus === "string" ? sp.focus : "";
  const groupParam = typeof sp.group === "string" ? sp.group : "";
  // 用 id 查一遍既做校验又把类型收窄成 MuscleGroupId，非法值直接当没选。
  const groupInfo = groupParam
    ? MUSCLE_GROUPS.find((group) => group.id === groupParam) ?? null
    : null;
  const activeGroup = groupInfo?.id ?? null;
  const groupMuscles = activeGroup
    ? items.filter((item) => item.group === activeGroup)
    : [];
  const groupSlugs = groupMuscles.length > 0 ? groupMuscles.map((item) => item.slug) : null;
  const selected = focus ? items.find((item) => item.slug === focus) ?? null : null;
  // 单块优先：同时带 ?group 和 ?focus 时以 ?focus 为准。
  const selectedSlug = selected?.slug ?? null;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        index="M9-7"
        kicker="Anatomy · Atlas"
        title="肌肉图谱"
        titleEn="Muscle Atlas · Interactive 3D"
        description="搜到、转起来、点一下：三维人体上单块肌肉高亮，皮肤 / 透视 / 肌肉三种看法自由切换；三视图继续负责位置示意。"
      />

      <div className="flex flex-wrap items-start justify-between gap-4 border-y border-line py-3">
        <p className="max-w-2xl text-[12px] leading-relaxed text-muted">
          共 <span className="text-ink">{items.length}</span> 块肌肉。
          搜索框里输入中文名 / 英文名 / 拉丁名，或者直接输入锻炼部位（背、胸、腿、核心）；
          部位会一次点亮整组，点具体肌肉再切到单块。在三维解剖台上拖动旋转、滚轮缩放、
          直接点肌肉也能选中。选中状态写在地址栏的{" "}
          <span className="font-mono text-ink">?focus=</span>（单块）或{" "}
          <span className="font-mono text-ink">?group=</span>（整组）里，
          三视图、信息卡和以后的动作 / 器械面板都读同一份状态。
        </p>
        <Link
          href={ROUTES.muscles}
          className="shrink-0 font-mono text-[11px] uppercase tracking-[0.12em] text-muted underline decoration-line underline-offset-4 hover:text-accent"
        >
          ← 返回肌肉列表
        </Link>
      </div>

      <MuscleSearch
        muscles={items}
        selectedSlug={selectedSlug}
        selectedGroup={selected ? null : activeGroup}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]">
        <div className="order-2 flex flex-col gap-5 lg:order-1">
          <aside
            aria-label="肌肉信息卡"
            data-muscle-info={selected?.slug ?? "none"}
            className="border border-line bg-surface/40 p-5"
          >
            {selected ? (
              <div className="flex flex-col gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                    Selected · 已选
                  </p>
                  <h2
                    className="mt-1 text-[26px] font-black leading-tight text-ink"
                    data-muscle-info-name
                  >
                    {selected.nameZh}
                  </h2>
                  <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                    {selected.nameEn}
                  </p>
                  {selected.latinName ? (
                    <p className="mt-1 text-[12px] italic text-muted">
                      {selected.latinName}
                    </p>
                  ) : null}
                </div>

                <ul className="flex flex-wrap gap-1.5">
                  <li className="border border-line px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                    {REGION_LABELS[selected.region]}
                  </li>
                  <li className="border border-line px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                    {MUSCLE_GROUPS.find((group) => group.id === selected.group)?.label ??
                      selected.group}
                  </li>
                  <li className="border border-line px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                    {LAYER_LABELS[selected.layer]}
                  </li>
                </ul>

                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                    Function · 主要功能
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink">
                    {selected.primaryFunction || "暂无功能描述。"}
                  </p>
                </div>

                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                    Top Exercises · 主发力动作
                  </p>
                  {selected.topExercises.length > 0 ? (
                    <ol className="mt-2 flex flex-col gap-1.5">
                      {selected.topExercises.map((name, index) => (
                        <li
                          key={name}
                          className="flex items-baseline gap-2 text-[13px] text-ink"
                        >
                          <span className="font-mono text-[10px] text-muted">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          {name}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-1 text-[12px] leading-relaxed text-muted">
                      动作库里暂无直接以它为主动力肌的动作。
                    </p>
                  )}
                </div>

                <Link
                  href={ROUTES.muscle(selected.slug)}
                  className="inline-flex w-fit items-center gap-1 font-mono text-[11px] uppercase tracking-[0.12em] text-accent underline decoration-accent/40 underline-offset-4 hover:text-ink"
                >
                  打开详情 → {selected.nameZh}
                </Link>
              </div>
            ) : groupInfo ? (
              <div className="flex flex-col gap-4" data-muscle-group-info={groupInfo.id}>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                    Body Part · 整组高亮
                  </p>
                  <h2 className="mt-1 flex items-baseline gap-2 text-[26px] font-black leading-tight text-ink">
                    {groupInfo.label}
                    <span className="font-mono text-[12px] font-normal uppercase tracking-[0.12em] text-muted">
                      {groupInfo.labelEn}
                    </span>
                  </h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    三维人体上这一组 {groupMuscles.length} 块同时点亮；点下面任意一块，
                    切到单块高亮并显示功能与主发力动作。
                  </p>
                </div>

                <ul className="flex flex-col divide-y divide-line/70 border-y border-line/70">
                  {groupMuscles.map((muscle) => (
                    <li key={muscle.slug}>
                      <Link
                        href={`/muscles/atlas?focus=${encodeURIComponent(muscle.slug)}`}
                        scroll={false}
                        data-group-muscle={muscle.slug}
                        className="flex items-baseline justify-between gap-3 px-1 py-2 hover:bg-surface"
                      >
                        <span className="min-w-0">
                          <span className="text-[14px] text-ink">{muscle.nameZh}</span>
                          <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                            {muscle.nameEn}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-muted">
                          {LAYER_LABELS[muscle.layer]}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>

                <p className="text-[11px] leading-relaxed text-muted">
                  想回到全身：点搜索区的「全部」，或按三维解剖台左下角的「清除选中」。
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
                  Selected · 未选
                </p>
                <p className="text-[15px] leading-relaxed text-ink">
                  搜一块肌肉，或者直接在三维人体上点它。
                </p>
                <p className="text-[12px] leading-relaxed text-muted">
                  直接输入部位（背 / 胸 / 腿 / 核心）会整组点亮；
                  选中单块后这里显示：身体部位、肌群、层次、主要功能，以及主发力动作前 3 条。
                </p>
              </div>
            )}
          </aside>

          <section aria-label="三视图" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2 border-b border-line pb-2">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                Planes · 三视图位置示意
              </h2>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                2D fallback
              </p>
            </div>
            <MuscleAtlasViewer muscles={items} selectedSlug={selectedSlug} />
            <p className="text-[11px] leading-relaxed text-muted">
              说明：三视图仍以肌群色块表示大致位置与层次，不表示肌肉形态；
              要看真实形态请用上面的三维解剖台。
            </p>
          </section>
        </div>

        <section
          aria-label="三维解剖台"
          className="order-1 flex flex-col gap-3 lg:order-2 lg:sticky lg:top-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              3D ·{" "}
              {selected
                ? `${selected.nameZh}（单块高亮）`
                : groupInfo
                  ? `${groupInfo.label} · ${groupMuscles.length} 块（整组高亮）`
                  : "整个人体 · 点肌肉选中"}
            </h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              Z-Anatomy · CC BY-SA 4.0
            </p>
          </div>
          <MuscleAtlas3D
            muscles={items}
            selectedSlug={selectedSlug}
            highlightSlugs={selectedSlug ? null : groupSlugs}
          />
          <p className="text-[11px] leading-relaxed text-muted">
            60 块浅层肌肉 + 完整体表，共约 30.7 万三角面，Draco 压缩后 1.25 MB。
            皮肤模式看外观，透视模式把皮肤降到半透明，肌肉模式只看肌肉层；
            悬停会显示名字，点击选中并同步到地址栏。
          </p>
        </section>
      </div>
    </div>
  );
}
