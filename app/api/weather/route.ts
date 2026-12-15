import { NextResponse } from "next/server";
import { placeById } from "@/lib/locations";
import { getWeather } from "@/lib/weather/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const place = placeById(url.searchParams.get("loc"));
  if (!place) return NextResponse.json({ error: "알 수 없는 동네예요." }, { status: 400 });

  // 개발 중 오류 화면 확인용(배포 환경에서는 무시)
  const simulate = process.env.NODE_ENV !== "production" ? url.searchParams.get("simulate") : null;
  if (simulate === "error") return NextResponse.json({ error: "시험용 오류" }, { status: 503 });

  try {
    const data = await getWeather(place, { simulateFail: simulate === "fail" });
    return NextResponse.json(data, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return NextResponse.json({ error: "기상청 자료를 불러오지 못했어요." }, { status: 503 });
  }
}
