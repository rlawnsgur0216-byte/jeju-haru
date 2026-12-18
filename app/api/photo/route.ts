// 장소 사진 찾기: /api/photo?q=이름 → { photo: { image, title, credit } | null }
// 같은 이름은 하루 동안 CDN에 보관해 관광공사 호출 횟수를 아낀다.
import { NextResponse } from "next/server";
import { findTourPhoto } from "@/lib/photos/tour";

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (q.length < 2) return NextResponse.json({ photo: null });
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return NextResponse.json({ photo: null, mode: "demo" });
  try {
    const photo = await findTourPhoto(q, key);
    return NextResponse.json({ photo }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch {
    // 사진은 꾸밈이라 실패해도 빈 칸으로 두고 오류를 띄우지 않는다
    return NextResponse.json({ photo: null, error: true }, { headers: { "Cache-Control": "public, s-maxage=600" } });
  }
}
