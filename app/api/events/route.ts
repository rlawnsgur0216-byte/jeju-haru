import { NextResponse } from "next/server";
import { demoPayload, getEvents } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  // 개발 중 오류·데모 화면 확인용(배포 환경에서는 무시). 화면 검사는 제공기관 서버 상태와 상관없게 demo를 쓴다.
  const simulate = process.env.NODE_ENV !== "production" ? url.searchParams.get("simulate") : null;
  if (simulate === "error") return NextResponse.json({ error: "시험용 오류" }, { status: 503 });
  if (simulate) return NextResponse.json(demoPayload()); // demo·warn 등 다른 시험 값은 데모 행사로
  try {
    const data = await getEvents();
    return NextResponse.json(data, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "행사 정보를 불러오지 못했어요." }, { status: 503 });
  }
}
