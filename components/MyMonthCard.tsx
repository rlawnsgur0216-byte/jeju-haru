"use client";
// 홈 "내 한 달": 입도 N일째 · 남은 장날 · 남은 주말 · 퇴도까지 D-N. 설정은 이 기기에만 있다(내 정보 > 내 제주 설정).
import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { kst } from "@/lib/date";
import { placeById, type Place } from "@/lib/locations";
import { myMonth } from "@/lib/stay";
import { Card } from "./ui";
import { useStay } from "./useStay";

export function MyMonthCard({ now, place }: { now: Date; place: Place }) {
  const { stay } = useStay();
  const home = placeById(stay.home) ?? place;
  const m = myMonth(stay, kst(now).ymd, home);
  if (!m) {
    return (
      // 오른쪽 끝은 떠 있는 검색 버튼(56px)이 놓일 수 있는 자리라, 좁은 화면에서는 글과 화살표를 그만큼 안쪽에 둔다
      <Link href="/me#stay" className="flex min-h-11 items-center gap-2 rounded-r16 bg-sea-soft py-2 pr-16 pl-4 text-caption font-medium text-sea xs:pr-4">
        <CalendarDays size={16} strokeWidth={1.75} aria-hidden />
        <span className="flex-1">체류 기간을 설정하면 내 한 달을 보여줘요</span>
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
      </Link>
    );
  }
  const parts: string[] = [];
  if (m.ended) parts.push("체류 기간이 끝났어요");
  if (m.untilArrive != null) parts.push(`입도까지 D-${m.untilArrive}`);
  if (m.dayN != null && !m.ended) parts.push(`입도 ${m.dayN}일째`);
  if (m.markets != null && m.market) parts.push(`남은 장날 ${m.markets}번`);
  if (m.weekends != null) parts.push(`남은 주말 ${m.weekends}번`);
  if (m.untilDepart != null) parts.push(m.untilDepart === 0 ? "오늘 퇴도" : `퇴도까지 D-${m.untilDepart}`);
  return (
    <Card className="px-4 py-3" aria-labelledby="month-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="month-title" className="flex items-center gap-2 text-label font-semibold text-ink-secondary">
          <CalendarDays size={16} strokeWidth={1.75} className="text-sea" aria-hidden /> 내 한 달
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
