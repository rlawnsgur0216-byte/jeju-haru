"use client";
// 알림 벨(오늘 화면 오른쪽 위)과 알림 화면이 같이 쓰는 부품. 자료는 이미 받는 특보·행사와 기기 안의 배출·장터 규칙만 쓴다.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { buildAlerts, readSeen, unseenCount, type AppAlert } from "@/lib/alerts";
import { kst } from "@/lib/date";
import { disposalNow, wasteForDate } from "@/lib/waste";
import { marketsOn } from "@/lib/markets";
import type { SeaPayload } from "@/lib/sea/types";
import type { EventsPayload } from "@/lib/events/types";
import type { Interest } from "@/lib/interests";

export function alertsFor(now: Date | null, sea: SeaPayload | null, events: EventsPayload | null, interests: Interest[] = []): AppAlert[] {
  if (!now) return [];
  const today = kst(now).ymd;
  const d = disposalNow(now);
  return buildAlerts({
    today,
    warnings: sea?.warnings.data ?? null,
    waste: wasteForDate(d.date, "jeju-si").homeAllowedChips,
    markets: marketsOn(today).map((m) => m.market.name),
    // 데모 행사는 알림으로 보내지 않는다(실제 행사처럼 보이지 않게)
    events: events?.mode === "live" ? events.events : [],
    interests,
  });
}

/** 오늘 화면 오른쪽 위 벨: 안 읽은 알림이 있으면 점과 개수 */
export function NotificationBell({ alerts }: { alerts: AppAlert[] }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    // 읽음 표시는 기기 저장소에만 있어서 화면이 뜬 뒤에 센다
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장소 값을 읽어 표시
    setCount(unseenCount(alerts, readSeen()));
  }, [alerts]);
  const label = count > 0 ? `알림, 안 읽은 중요 알림(특보·관심) ${count}개` : "알림";
  return (
    <Link href="/alerts" aria-label={label} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-primary hover:bg-bg-sunken">
      <Bell size={24} strokeWidth={1.75} aria-hidden />
      {count > 0 && (
        <span aria-hidden className="absolute top-0.5 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-risk px-1 font-num text-label leading-none font-semibold text-on-brand">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
