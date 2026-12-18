// 사이트 지도(sitemap.xml): 누구나 보는 공개 화면만. /api, /me, 로그인·문의·알림처럼 사람마다 다른 화면은 뺀다.
import type { MetadataRoute } from "next";
import { marketData } from "@/lib/markets";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: { path: string; freq: "daily" | "weekly" | "monthly"; priority: number }[] = [
    { path: "/", freq: "daily", priority: 1 },
    { path: "/week", freq: "daily", priority: 0.8 },
    { path: "/market", freq: "weekly", priority: 0.8 },
    { path: "/events", freq: "daily", priority: 0.7 },
    { path: "/map", freq: "monthly", priority: 0.5 },
    { path: "/community", freq: "daily", priority: 0.5 },
    { path: "/search", freq: "monthly", priority: 0.4 },
    { path: "/ask", freq: "monthly", priority: 0.4 },
    { path: "/start", freq: "monthly", priority: 0.4 },
    { path: "/privacy", freq: "monthly", priority: 0.2 },
  ];
  return [
    ...pages.map((p) => ({ url: `${SITE_URL}${p.path === "/" ? "" : p.path}`, changeFrequency: p.freq, priority: p.priority })),
    ...marketData.markets.map((m) => ({ url: `${SITE_URL}/market/${m.id}`, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
