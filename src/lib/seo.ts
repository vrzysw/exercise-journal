import type { Metadata } from "next";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from "./site";

/** 分享卡尺寸：1200×630（Open Graph 通用比例，微信/Slack/Telegram 都不裁字） */
export const OG_SIZE = { width: 1200, height: 630 } as const;

export type ShareCard =
  | "home"
  | "muscles"
  | "equipment"
  | "exercises"
  | "nutrition"
  | "journal"
  /** 宣传页 /promo 与「关于网站」/about 共用（M12-7）：这两页是同一个传播入口 */
  | "promo";

/** 各栏目分享图在 public/og/ 下的路径；文件名与 scripts/gen-og.mjs 的产物一一对应。 */
export const SHARE_CARD_PATHS: Record<ShareCard, string> = {
  home: "/og/home.png",
  muscles: "/og/muscles.png",
  equipment: "/og/equipment.png",
  exercises: "/og/exercises.png",
  nutrition: "/og/nutrition.png",
  journal: "/og/journal.png",
  promo: "/og/promo.png",
};

/**
 * 生成一页的 openGraph + twitter 元信息。
 *
 * 为什么放在一处：Next 的 openGraph 是**浅合并**——页面里一旦写了 openGraph，
 * 就会整块盖掉 layout 的默认值（包括图片）。所以每个要分享的页面都必须带上自己的图，
 * 不能只写 title/description 就以为会继承。
 *
 * 不传 card 时用站点默认图；传了就换成对应栏目的图。
 */
export function shareMetadata(input: {
  title: string;
  description?: string;
  card?: ShareCard;
  /** 传了才写 og:url；除首页外一般不传（页面自己的地址由 Next 从 metadataBase 推导） */
  url?: string;
}): Pick<Metadata, "openGraph" | "twitter"> {
  const title = input.title;
  const description = input.description ?? SITE_DESCRIPTION;
  const image = SHARE_CARD_PATHS[input.card ?? "home"];
  return {
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      locale: "zh_CN",
      type: "website",
      ...(input.url ? { url: input.url } : {}),
      images: [{ url: image, ...OG_SIZE, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export { SITE_TITLE };
