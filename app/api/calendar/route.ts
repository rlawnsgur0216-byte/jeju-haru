// 캘린더 구독(.ics). 주소: /api/calendar?place=nohyeong[&inc=waste,market,event][&mk=시장ID,...][&ev=행사ID,...]
// 개인 정보는 받지 않는다(동네 코드와 고른 항목만). 잘못된 값은 400.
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
  if (q.include.includes("event") && q.eventIds.length) {
    try {
      const ev = await getEvents(now);
      // 데모 행사는 캘린더에 넣지 않는다(실제 일정처럼 보이지 않게)
      if (ev.mode === "live") events = ev.events;
    } catch {
      /* 행사를 못 받아도 배출·장날은 보낸다 */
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
