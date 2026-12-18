// 장소 사진 찾기: /api/photo?q=이름 → { photo: { image, title, credit } | null }
// 같은 이름은 하루 동안 CDN에 보관해 관광공사 호출 횟수를 아낀다.
import { NextResponse } from "next/server";
import { findTourPhoto } from "@/lib/photos/tour";
import { catalog, matchPlace } from "@/lib/photos/visitjeju";

/** 관광공사에 사진이 없으면 비짓제주 관광지(작은 오름 등)에서 이름이 같은 곳 사진 */
async function visitJejuPhoto(q: string) {
  const hit = matchPlace(await catalog("places"), q);
  return hit ? { image: hit.thumb!, fallback: hit.image && hit.image !== hit.thumb ? hit.image : null, title: hit.title, credit: "비짓제주" } : null;
}

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (q.length < 2) return NextResponse.json({ photo: null });
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) {
    const photo = await visitJejuPhoto(q).catch(() => null);
    return NextResponse.json(photo ? { photo } : { photo: null, mode: "demo" });
  }
  try {
    const photo = (await findTourPhoto(q, key).catch(() => null)) ?? (await visitJejuPhoto(q).catch(() => null));
    return NextResponse.json({ photo }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch {
    // 사진은 꾸밈이라 실패해도 빈 칸으로 두고 오류를 띄우지 않는다
    return NextResponse.json({ photo: null, error: true }, { headers: { "Cache-Control": "public, s-maxage=600" } });
  }
}
