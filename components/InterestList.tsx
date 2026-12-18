"use client";
// 내 정보 > 관심 목록: 하트를 누른 행사·오일장. 기기에만 저장되어 로그인과 상관없이 보인다.
import Link from "next/link";
import { CalendarHeart, Heart, Store } from "lucide-react";
import { formatMonthDay, kst } from "@/lib/date";
import { marketById, upcomingDates } from "@/lib/markets";
import { REMIND_DAYS } from "@/lib/interests";
import { Card, EmptyState } from "./ui";
import { HeartButton, useInterests } from "./Interests";
import { EventCalendarButton } from "./EventCalendarButton";

export function InterestList() {
  const { list } = useInterests();
  const today = kst().ymd;
  const live = list.filter((x) => x.kind !== "event" || x.end >= today);
  return (
    <Card className="mt-3 p-4">
      <h2 className="flex items-center gap-1.5 text-heading">
        <Heart size={18} strokeWidth={1.75} className="text-risk" aria-hidden />
        관심 목록
      </h2>
      <p className="text-caption text-ink-secondary">행사·오일장의 하트를 누르면 여기에 모여요. 날짜가 {REMIND_DAYS}일 안으로 다가오거나 당일이면 알림(벨)의 &lsquo;관심 등록&rsquo; 묶음에 뜨고 벨 숫자에 세요. 관심 등록하지 않은 이번 주 행사·장날·배출은 알림 화면에 참고로만 따로 보여요. 이 기기에만 저장돼요.</p>
      {live.length === 0 ? (
        <EmptyState title="관심 등록한 곳이 없어요" body="장·행사 탭에서 하트를 눌러 보세요." />
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {live.map((x) => {
            const m = x.kind === "market" ? marketById(x.id) : null;
            const next = m ? upcomingDates(m, today, 1)[0] : null;
            const sub = x.kind === "event" ? `행사 · ${formatMonthDay(x.start)}~${formatMonthDay(x.end)}` : `오일장 · 다음 장날 ${next ? formatMonthDay(next) : "확인 필요"}`;
            const Icon = x.kind === "event" ? CalendarHeart : Store;
            const body = (
              <>
                <Icon size={20} strokeWidth={1.75} className="shrink-0 text-sea" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium text-ink-primary">{x.title}</span>
                  <span className="block truncate text-caption text-ink-secondary">{sub}</span>
                </span>
              </>
            );
            return (
              <li key={`${x.kind}:${x.id}`} className="flex flex-wrap items-center">
                {x.kind === "market" ? (
                  <Link href={`/market/${x.id}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
                    {body}
                  </Link>
                ) : x.link ? (
                  <a href={x.link} target="_blank" rel="noopener noreferrer" className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
                    {body}
                  </a>
                ) : (
                  <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3">{body}</div>
                )}
                {x.kind === "event" && x.start && x.end && (
                  <EventCalendarButton e={{ id: x.id, title: x.title, start: x.start, end: x.end, addr: null, tel: null, link: x.link ?? "https://jeju-haru.vercel.app/events" }} today={today} />
                )}
                <HeartButton item={x} name={x.title} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
