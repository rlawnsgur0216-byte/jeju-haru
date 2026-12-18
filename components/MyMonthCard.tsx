"use client";
// 홈 "내 제주살이": 입도 N일째(또는 입도까지 D-N) · 앞으로 30일 장날. 설정은 이 기기에만 있다(내 정보 > 내 제주 설정).
import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { kst } from "@/lib/date";
import { placeById, type Place } from "@/lib/locations";
import { MONTH_AHEAD_DAYS, myMonth } from "@/lib/stay";
import { Card } from "./ui";
import { useStay } from "./useStay";

export function MyMonthCard({ now, place }: { now: Date; place: Place }) {
  const { stay } = useStay();
  const home = placeById(stay.home) ?? place;
  const m = myMonth(stay, kst(now).ymd, home);
  if (!m) {
    return (
      // 오른쪽 끝은 떠 있는 검색 버튼(56px)이 놓일 수 있는 자리라, 좁은 화면에서는 글과 화살표를 그만큼 안쪽에 둔다
      <Link href="/me#stay" className="flex min-h-11 items-center gap-2 rounded-r16 bg-warn-soft py-2 pr-16 pl-4 text-caption font-medium text-ink-primary xs:pr-4">
        <CalendarDays size={16} strokeWidth={1.75} aria-hidden />
        <span className="flex-1">입도일을 넣으면 제주살이 며칠째인지 보여줘요</span>
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
      </Link>
    );
  }
  const parts: string[] = [];
  if (m.untilArrive != null) parts.push(`입도까지 D-${m.untilArrive}`);
  // 1년이 넘으면 날 수 대신 "제주살이 N년째"(4311일째처럼 큰 숫자는 읽기 어려움)
  if (m.dayN != null) parts.push(m.dayN > 365 && m.career ? m.career : `입도 ${m.dayN}일째`);
  if (m.markets != null && m.market) parts.push(`${m.untilArrive != null ? "입도 뒤" : "앞으로"} ${MONTH_AHEAD_DAYS}일 장날 ${m.markets}번`);
  return (
    <Card className="px-4 py-3" aria-labelledby="month-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="month-title" className="flex items-center gap-2 text-label font-semibold text-ink-secondary">
          <CalendarDays size={16} strokeWidth={1.75} className="text-citrus" aria-hidden /> 내 제주살이
        </h2>
        <Link href="/me#stay" className="-my-2 -mr-2 inline-flex min-h-11 items-center px-2 text-caption font-medium text-sea">
          바꾸기
        </Link>
      </div>
      <p className="mt-1 break-keep font-num text-body font-semibold text-ink-primary">{parts.join(" · ")}</p>
      {(m.untilArrive != null || (m.dayN != null && m.dayN <= 7)) && (
        <Link href="/start" className="mt-1 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea">
          입주 첫 주 체크리스트 보기 <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
        </Link>
      )}
      {m.market && m.markets != null && (
        <p className="mt-1 text-caption text-ink-secondary">
          장날은 {stay.home ? "숙소 동네" : `고른 동네(${home.name})`}에서 가까운 {m.market.name} 기준{m.market.verified ? "" : " · 확인 필요"}
        </p>
      )}
    </Card>
  );
}
