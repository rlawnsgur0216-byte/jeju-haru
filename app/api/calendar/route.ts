// 캘린더 구독(.ics). 주소: /api/calendar?markets=시장ID,시장ID (하트 누른 시장의 장날만, 최대 10곳)
// 예전 주소(place=, inc=, mk=, ev=)도 받는다: inc=waste는 조용히 무시(배출은 더 이상 넣지 않음).
// 개인 정보는 받지 않는다(시장 코드만). 모르는 시장 코드·모르는 항목은 400.
import { NextResponse } from "next/server";
import { buildCalendar, parseCalQuery } from "@/lib/calendar";
import { kst } from "@/lib/date";
import { getEvents } from "@/lib/events/service";
import type { JejuEvent } from "@/lib/events/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = parseCalQuery(new URL(req.url).searchParams);
  if ("error" in q) return NextResponse.json({ error: q.error }, { status: 400 });

  const now = new Date();
  let events: JejuEvent[] = [];
  if (q.eventIds.length) {
    try {
      const ev = await getEvents(now);
      // 데모 행사는 캘린더에 넣지 않는다(실제 일정처럼 보이지 않게)
      if (ev.mode === "live") events = ev.events;
    } catch {
      /* 행사를 못 받아도 장날은 보낸다 */
    }
  }
  const body = buildCalendar(q, kst(now).ymd, now, events);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="jeju-haru.ics"',
      // 캘린더 앱은 보통 몇 시간에 한 번 다시 받는다. 같은 주소는 6시간 동안 CDN이 같은 본문을 준다
      "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
    },
  });
}
