// 검색 엔진 안내(robots.txt): 공개 화면만 열고, API·내 정보·로그인 이후 화면은 막는다.
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/me", "/auth/", "/inquiry", "/alerts", "/offline"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
