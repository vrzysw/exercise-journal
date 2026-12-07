import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnatomyField, MuscleDetailViewer } from "@/features/muscles";
import type { AtlasMuscleVM } from "@/components/atlas/atlas-views.data";
import { MuscleMap } from "@/components/atlas";
import {
  JOINT_ACTION_LABELS,
  LAYER_LABELS,
  MOVEMENT_PATTERN_LABELS,
  MUSCLE_GROUPS,
  REGION_LABELS,
  RESISTANCE_TYPE_LABELS,
} from "@/domain";
import {
  getMuscleBySlug,
  listEquipment,
  listEquipmentForMuscle,
  listEquipmentUsageForMuscle,
  listExercisesForMuscle,
  listMuscles,
} from "@/data/repositories";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/cn";

type Params = { slug: string };

/** 10 条肌肉在构建期全部预生成：一期是纯静态知识库，没有理由等运行时 */
export async function generateStaticParams(): Promise<Params[]> {
  const muscles = await listMuscles();
  return muscles.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const muscle = await getMuscleBySlug(slug);
  if (!muscle) return { title: "肌肉未找到" };
  return {
    title: `${muscle.nameZh} ${muscle.nameEn}`,
    description: `${muscle.nameZh}（${muscle.nameEn}）：起点、止点、神经支配、关节功能与关联训练动作。`,
  };
}

const groupLabel = (groupId: string) =>
  MUSCLE_GROUPS.find((g) => g.id === groupId)?.label ?? groupId;

export default async function MuscleDetailPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const muscle = await getMuscleBySlug(slug);
  if (!muscle) notFound();

  const [exercises, equipment, equipmentUsage, allEquipment, allMuscles] = await Promise.all([
    listExercisesForMuscle(muscle.id),
    listEquipmentForMuscle(muscle.id),
    listEquipmentUsageForMuscle(muscle.id),
    listEquipment(),
    listMuscles(),
  ]);

  // 嵌入的 3D 台只需要短字段；当前这块肌肉的「主发力动作」用于悬停卡，
  // 其他肌肉留空——点到别的肌肉会直接跳页，不在本页展开信息卡。
  const atlasMuscles: AtlasMuscleVM[] = allMuscles.map((item) => ({
    id: item.id,
    slug: item.slug,
    nameZh: item.nameZh,
    nameEn: item.nameEn,
    latinName: item.latinName,
    region: item.region,
    group: item.group,
    layer: item.layer,
    primaryFunction: item.functions[0] ?? "",
    topExercises: item.id === muscle.id ? exercises.slice(0, 3).map((x) => x.nameZh) : [],
  }));

  const equipmentName = new Map(allEquipment.map((e) => [e.id, e.nameZh]));
  const primary = exercises.filter((x) => x.primaryMuscleIds.includes(muscle.id));
  const secondary = exercises.filter(
    (x) => !x.primaryMuscleIds.includes(muscle.id) && x.secondaryMuscleIds.includes(muscle.id),
  );
  const verified = muscle.anatomy.verified;

  // 器械一栏要合并两条来源，否则会重复显示（龙门架既是直接目标、又被动作用到）：
  // 1) 动作串起来的（主）2) 器械自己声明了目标但还没有动作串起来（补，标记为"直接目标"）
  const directIds = new Set(equipment.map((e) => e.id));
  const usageById = new Map(equipmentUsage.map((u) => [u.equipment.id, u.exerciseSlugs.length]));
  const equipmentRows = [
    ...equipmentUsage.map(({ equipment: e, exerciseSlugs }) => ({
      equipment: e,
      exerciseCount: exerciseSlugs.length,
      isDirectTarget: directIds.has(e.id),
    })),
    ...equipment
      .filter((e) => !usageById.has(e.id))
      .map((e) => ({ equipment: e, exerciseCount: 0, isDirectTarget: true })),
  ].sort(
    (a, b) =>
      b.exerciseCount - a.exerciseCount ||
      a.equipment.nameZh.localeCompare(b.equipment.nameZh, "zh"),
  );

  return (
    <article className="flex flex-col gap-9">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
        <Link href={ROUTES.muscles} className="hover:text-accent">
          ← 肌肉图谱
        </Link>
        <span className="text-muted">/</span>
        <span>{REGION_LABELS[muscle.region]}</span>
        <span className="text-muted">/</span>
        <span className="text-ink">{groupLabel(muscle.group)}</span>
        <Link
          href={`${ROUTES.muscles}/atlas?focus=${encodeURIComponent(muscle.slug)}`}
          className="ml-auto normal-case tracking-normal text-accent underline decoration-accent/40 underline-offset-4 hover:text-ink"
        >
          在图谱里看 →
        </Link>
      </div>

      <header className="flex flex-col gap-4 border-b border-line pb-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[clamp(34px,5.5vw,60px)] font-black leading-[0.98] tracking-[-0.02em] text-ink">
              {muscle.nameZh}
            </h1>
            <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.18em] text-muted">
              {muscle.nameEn}
            </p>
            {muscle.latinName && (
              <p className="mt-1 text-[13px] italic text-muted">{muscle.latinName}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-3">
            <span
              className={cn(
                "border px-2 py-1 font-mono text-[10px] uppercase leading-none tracking-[0.14em]",
                verified ? "border-accent/50 text-accent" : "border-line text-muted",
              )}
            >
              {verified ? "Anatomy Verified" : "Anatomy Pending"}
            </span>
            <figure className="flex flex-col items-center gap-1.5">
              {/* 176px：150 在 1440 屏上两具小人只有指甲盖大，读不出"高亮在身体哪一段" */}
              <MuscleMap group={muscle.group} size={176} className="text-muted" />
              <figcaption className="max-w-[176px] text-center font-mono text-[9px] leading-relaxed tracking-[0.06em] text-muted">
                示意图：只表示位置
                <br />
                不表示肌肉形态
              </figcaption>
            </figure>
          </div>
        </div>

        <ul className="flex flex-wrap gap-1.5">
          <li className="border border-line px-2 py-1 text-[11px] leading-none text-muted">
            {LAYER_LABELS[muscle.layer]}层
          </li>
          <li className="border border-line px-2 py-1 text-[11px] leading-none text-muted">
            {REGION_LABELS[muscle.region]}
          </li>
          <li className="border border-line px-2 py-1 text-[11px] leading-none text-muted">
            {groupLabel(muscle.group)}肌群
          </li>
        </ul>
      </header>

      <section data-muscle-3d-embed className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
            In 3D · 在人体上的位置
          </h2>
          <Link
            href={`${ROUTES.muscles}/atlas?focus=${encodeURIComponent(muscle.slug)}`}
            className="text-[12px] text-muted underline decoration-line underline-offset-4 transition-colors hover:text-accent"
          >
            在完整解剖台里看 →
          </Link>
        </div>
        <MuscleDetailViewer muscles={atlasMuscles} slug={muscle.slug} />
        <p className="text-[11px] leading-relaxed text-muted">
          60 块浅层肌肉，{muscle.nameZh}已自动高亮；拖动旋转，点其他肌肉可直接跳到它的详情页。
          模型滚到这里才下载（约 1.2 MB），来源 Z-Anatomy（CC BY-SA 4.0）。
        </p>
      </section>

      {!verified && (
        <aside className="border-l-2 border-accent/60 bg-accent/[0.05] px-4 py-3">
          <p className="text-[13px] leading-relaxed text-ink">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
              待校对
            </span>
            <span className="mx-2 text-muted">·</span>
            {muscle.anatomy.note ?? "该肌肉的解剖字段尚未校对。"}
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            下面标「待校对」的字段是空缺，不是「没有这个结构」。功能区与关节动作属于通识内容，
            不受此标记影响。
          </p>
        </aside>
      )}

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        {/* 左列：解剖 + 功能 */}
        <div className="flex flex-col gap-9">
          <section className="flex flex-col gap-2">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
              Attachments · 附着
            </h2>
            <AnatomyField field="origin" label="起点" value={muscle.origin} />
            <AnatomyField field="insertion" label="止点" value={muscle.insertion} />
            <AnatomyField field="innervation" label="神经支配" value={muscle.innervation} />
            <p className="border-t border-line/70 pt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.1em] text-muted">
              出处 {muscle.anatomy.sourceRef?.label ?? "未标注"}
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
              Function · 功能
            </h2>
            <ol className="flex flex-col gap-2.5">
              {muscle.functions.map((f, i) => (
                <li key={f} className="flex gap-3">
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] text-muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[14px] leading-relaxed text-ink">{f}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* 右列：关节功能 + 关联 */}
        <div className="flex flex-col gap-9">
          <section className="flex flex-col gap-3">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
              Joint Actions · 关节功能
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {muscle.jointActions.map((a) => (
                <li
                  key={a}
                  className="border border-line bg-surface/40 px-2 py-1 text-[12px] leading-none text-ink"
                >
                  {JOINT_ACTION_LABELS[a]}
                </li>
              ))}
            </ul>
            <p className="text-[11px] leading-relaxed text-muted">
              用解剖学标准术语，不用「练胸/练背」式口语——后者描述的是训练意图，不是关节运动。
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-baseline justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
              <span>Exercises · 关联动作</span>
              <span className="text-muted">{exercises.length}</span>
            </h2>

            {exercises.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-muted">
                当前动作库里没有直接关联到这块肌肉的动作。动作库在一期只覆盖常见复合与孤立动作，
                冷门肌肉为空是正常结果，不代表它不参与训练。
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                <RelationList
                  title="主发力"
                  items={primary}
                  equipmentName={equipmentName}
                  tone="primary"
                />
                <RelationList
                  title="协同"
                  items={secondary}
                  equipmentName={equipmentName}
                  tone="secondary"
                />
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-baseline justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
              <span>Equipment · 练它会用到</span>
              <span className="text-muted">{equipmentRows.length}</span>
            </h2>
            <p className="text-[12px] leading-relaxed text-muted">
              走「肌肉 → 动作 → 器械」这条路：练这块肌肉的动作用到什么，就列什么，括号里是动作数。
              标「直接目标」的那几台是器械自己声明的——只有固定轨迹器械和自重台架会写，
              杠铃哑铃这类通用载荷不写，因为它们做什么取决于动作。
            </p>
            {equipmentRows.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-muted">
                暂无动作同时引用这块肌肉与任何器械。
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-line/70 border-t border-line/70">
                {equipmentRows.map(({ equipment: e, exerciseCount, isDirectTarget }) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <Link
                        href={ROUTES.equipmentItem(e.slug)}
                        className="text-[14px] text-ink underline decoration-transparent underline-offset-4 transition-colors hover:decoration-accent"
                      >
                        {e.nameZh}
                      </Link>
                      {exerciseCount > 0 && (
                        <span className="ml-2 font-mono text-[10px] text-muted">
                          {exerciseCount} 个动作
                        </span>
                      )}
                      {isDirectTarget && (
                        <span className="ml-2 border border-accent/40 px-1 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-accent">
                          直接目标
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                      {RESISTANCE_TYPE_LABELS[e.resistanceType]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <p className="border-t border-line pt-5 text-[12px] leading-relaxed text-muted">
        以上为健身知识学习与训练参考，<span className="text-muted">非医疗建议</span>。
        解剖数值与训练安排请以专业教材、教练或医生意见为准。详见{" "}
        <Link href={ROUTES.disclaimer} className="text-accent underline underline-offset-4">
          免责声明
        </Link>
        。
      </p>
    </article>
  );
}

interface RelationItem {
  id: string;
  slug: string;
  nameZh: string;
  nameEn: string;
  pattern: keyof typeof MOVEMENT_PATTERN_LABELS;
  isCompound: boolean;
  equipmentIds: string[];
}

function RelationList({
  title,
  items,
  equipmentName,
  tone,
}: {
  title: string;
  items: readonly RelationItem[];
  equipmentName: Map<string, string>;
  tone: "primary" | "secondary";
}) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
        {title} · {items.length}
      </p>
      <ul className="flex flex-col gap-2">
        {items.map((x) => (
          <li key={x.id}>
            <Link
              href={ROUTES.exercise(x.slug)}
              className={cn(
                "flex flex-col gap-1 border-l px-3 py-1.5 transition-colors",
                tone === "primary"
                  ? "border-accent/50 hover:border-accent hover:bg-surface"
                  : "border-line hover:border-accent/60 hover:bg-surface",
              )}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] text-ink">{x.nameZh}</span>
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                  {MOVEMENT_PATTERN_LABELS[x.pattern]} · {x.isCompound ? "复合" : "孤立"}
                </span>
              </div>
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                {x.nameEn}
                {x.equipmentIds.length > 0 && (
                  <span className="ml-2 text-muted">
                    [{x.equipmentIds.map((id) => equipmentName.get(id) ?? id).join(" / ")}]
                  </span>
                )}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
