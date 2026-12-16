import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * robots（M13-3）：公开知识库全部允许；
 * 只挡三类不该被索引的入口：排障、登录/鉴权、离线兜底页。
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/diagnostics", "/login", "/auth/", "/offline"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
