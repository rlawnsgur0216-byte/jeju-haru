"use client";
// 제주 행사: 한국관광공사 행사정보 + 한국문화정보원 공연·전시 + 직접 정리(제주 전체, 앞으로 60일).
// 오늘 화면(variant "now")은 지금 열리는 행사(이번 주에 시작·끝나는 것 먼저, 6개월 넘는 상설·장기 전시는 따로 한 줄),
// 주간 화면(variant "week")은 이번 주(오늘~6일 뒤)에 열리는 행사를 곧 끝나는 순으로 보여 준다(행사 탭과 같은 묶음). 행사가 없으면 '곧 시작하는 행사'를 대신 보여 준다.
// 전체 목록은 행사 탭(/events). 누르면 '대한민국 구석구석'에서 자세히 본다.
import { useState } from "react";
import Link from "next/link";
import { CalendarHeart, ExternalLink, MapPin, Palette, PartyPopper, Ticket } from "lucide-react";
import { addDays, dayOfWeek, formatMonthDay, formatRange, kst, WEEKDAYS, type Ymd } from "@/lib/date";
import { eventBadge, homeEvents, soonEvents, weekOpenEvents } from "@/lib/events/parse";
import type { EventsPayload, JejuEvent } from "@/lib/events/types";
import { Card, Chip, DemoChip, ErrorState, LoadingBlock, RefreshButton } from "./ui";
import { useEvents } from "./hooks";
import { PlacePhoto } from "./PlacePhoto";
import { CardFooter, MoreButton } from "./MoreButton";
import { HeartButton } from "./Interests";
import { EventCalendarButton } from "./EventCalendarButton";
import { SourceNote } from "./SourceNote";
import { placeHref } from "@/lib/placeLink";

/** 행사 주소에서 장소 이름(마지막 낱말, 예: "제주4.3평화기념관")을 지도 제목으로 */
function venueName(addr: string): string {
  return addr.replace(/^제주특별자치도\s*/, "").replace(/^(제주시|서귀포시)\s*/, "").split(/\s+/).at(-1) || addr;
}

const kstClock = (iso: string) => {
  const k = kst(new Date(iso));
  return `${formatMonthDay(k.ymd)} ${k.hour}:${String(k.minute).padStart(2, "0")}`;
};

type Variant = "now" | "week";

const TEXT: Record<Variant, { title: string; empty: string; show: number }> = {
  now: { title: "지금 열리는 제주 행사", empty: "오늘 진행 중인 제주 행사가 없어요.", show: 2 },
  week: { title: "이번 주 제주 행사", empty: "이번 주에 열리는 제주 행사가 없어요.", show: 2 },
};

function dateText(start: Ymd, end: Ymd) {
  return start === end ? `${formatMonthDay(start)}(${WEEKDAYS[dayOfWeek(start)]})` : formatRange(start, end);
}


/** 행사 한 줄: 제목·날짜·주소와 날짜 배지, 누르면 대한민국 구석구석(새 창) */
export function EventRow({ e, today }: { e: JejuEvent; today: Ymd }) {
  const b = eventBadge(e, today);
  return (
    // 오른쪽 한 칸(44px)에 하트와 캘린더 버튼을 위아래로 둬서 좁은 화면(320px)에서도 제목 폭을 지킨다
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start">
    <a href={e.link} target="_blank" rel="noopener noreferrer" className="col-start-1 row-span-2 row-start-1 flex min-h-11 min-w-0 items-start gap-3 py-2.5">
      <PlacePhoto name={e.title} src={e.image} icon={e.kind && /전시/.test(e.kind) ? Palette : e.kind ? Ticket : CalendarHeart} />
      <span className="min-w-0 flex-1">
        {/* 좁은 화면(320px)에서 제목이 한두 글자씩 세로로 쪼개지지 않게, 상태 표시는 제목 위 줄에 둔다 */}
        <span className="mb-1 flex flex-wrap gap-1">
          <Chip tone={b.tone}>{b.label}</Chip>
          {e.verified === false && <Chip tone="warn">확인 필요</Chip>}
        </span>
        <span className="block text-body font-medium break-keep">{e.title}</span>
        <span className="block font-num text-caption text-ink-secondary">
          {e.kind && <span className="font-sans">{e.kind} · </span>}
          {dateText(e.start, e.end)}
        </span>
      </span>
      <ExternalLink size={16} strokeWidth={1.75} className="mt-1 shrink-0 text-ink-tertiary" aria-hidden />
      <span className="sr-only">{e.linkType === "official" ? "공식 안내 보기(새 창)" : "검색 결과로 찾아보기(새 창)"}</span>
    </a>
    {e.addr && (
      // 주소는 앱 지도(아래에 카카오맵 길찾기)로. 행사 안내 링크와 따로 눌린다
      <Link href={placeHref(venueName(e.addr), { addr: e.addr })} className="col-start-1 row-start-3 -mt-2 mb-1 ml-[68px] flex min-h-11 min-w-0 items-center gap-1 text-caption text-ink-secondary">
        <MapPin size={14} strokeWidth={1.75} className="shrink-0 text-sea" aria-hidden />
        <span className="truncate underline decoration-line underline-offset-2">{e.addr}</span>
        <span className="sr-only">지도 보기</span>
      </Link>
    )}
    <EventCalendarButton e={e} today={today} className="col-start-2 row-start-2" panelClassName="col-span-2 row-start-4" />
    {e.end >= today && <HeartButton item={{ kind: "event", id: e.id, title: e.title, start: e.start, end: e.end, link: e.link, addedAt: today }} name={e.title} className="col-start-2 row-start-1 mt-1.5" />}
    </div>
  );
}

/** 데모·확인 필요·이전 자료 표시 */
export function EventsStatusChips({ data, stale }: { data: EventsPayload | null; stale: boolean }) {
  return (
    <>
      {data?.mode === "demo" && <DemoChip />}
      {data?.mode === "live" && !data.verified && <Chip tone="warn">확인 필요</Chip>}
      {stale && <Chip tone="warn">이전 자료</Chip>}
    </>
  );
}

/** 출처와 확인 시각 */
export function EventsSource({ data }: { data: EventsPayload }) {
  const at = new Date(data.fetchedAt).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
  return (
    <SourceNote label="출처·확인 시각 보기">
      <p>
      <a href={data.source.url} target="_blank" rel="noopener noreferrer" className="underline">
        {data.source.name}
      </a>{" "}
      · 오늘 {at} 확인 · 일정은 바뀔 수 있으니 공식 안내를 확인하세요.
      {data.events.some((e) => e.image) && (
        <span className="block">사진: {[...new Set(data.events.map((e) => e.imageCredit).filter(Boolean))].join(" · ")} 제공(출처 표시)</span>
      )}
      {data.extra?.map((x) => (
        <span key={x.name} className="block">
          {x.label ?? "공연·전시"}:{" "}
          <a href={x.url} target="_blank" rel="noopener noreferrer" className="underline">
            {x.name}
          </a>{" "}
          {x.status === "live" ? `${x.liveText ?? `${x.count}개 함께 보여요`}${x.verified ? "" : " (항목 확인 필요)"}` : x.status === "stale" ? `지금 불러오지 못해 마지막으로 받은 자료 ${x.count}개를 보여요${x.fetchedAt ? `(${kstClock(x.fetchedAt)} 기준)` : ""}` : x.status === "pending" ? "활용신청 승인 대기 중이라 아직 빠져 있어요" : "지금 불러오지 못해 빠져 있어요"}
        </span>
      ))}
      </p>
    </SourceNote>
  );
}

export function EventsCard({ today, enabled = true, variant, className = "mt-5" }: { today: Ymd; enabled?: boolean; variant: Variant; className?: string }) {
  const ev = useEvents(enabled);
  const [all, setAll] = useState(false);
  const t = TEXT[variant];
  const titleId = `events-${variant}-title`;

  if (ev.status === "loading") return <LoadingBlock label="제주 행사 불러오는 중…" className={`${className} h-[132px] rounded-r20`} />;

  const title = (
    <div className="flex items-center justify-between gap-2">
      <h2 id={titleId} className="flex items-center gap-2 text-heading">
        {variant === "now" ? (
          <PartyPopper size={20} strokeWidth={1.75} className="text-citrus" aria-hidden />
        ) : (
          <CalendarHeart size={20} strokeWidth={1.75} className="text-citrus" aria-hidden />
        )}{" "}
        {t.title}
      </h2>
      <span className="flex items-center gap-1">
        <EventsStatusChips data={ev.data} stale={ev.status === "stale"} />
        <RefreshButton label="제주 행사" busy={ev.refreshing} onClick={ev.retry} className="-my-2" />
      </span>
    </div>
  );

  if (ev.status === "error")
    return (
      <Card className={`${className} px-5 py-4`} aria-labelledby={titleId}>
        {title}
        <ErrorState title="행사 정보를 불러오지 못했어요" body={ev.error} onRetry={ev.retry} />
      </Card>
    );

  const d = ev.data;
  const picked = variant === "now" ? homeEvents(d.events, today) : weekOpenEvents(d.events, today);
  const events = picked.main;
  const long = picked.long;
  // 보여 줄 행사가 없으면 빈 칸 대신 곧 시작하는 행사
  const soon = events.length === 0 ? soonEvents(d.events.filter((e) => !events.includes(e)), variant === "week" ? addDays(today, 6) : today) : [];
  // 이 카드에 안 나온 나머지는 행사 탭에서
  const rest = d.events.length - events.length - long.length - soon.length;
  const list = all ? events : events.slice(0, t.show);
  return (
    <Card className={`${className} px-5 py-4`} aria-labelledby={titleId}>
      {title}
      {(d.notice || ev.status === "stale") && <p className="mt-1 text-caption text-warn">{d.notice ?? ev.error}</p>}
      {events.length === 0 ? (
        <>
          <p className="mt-2 text-body text-ink-secondary">{t.empty}</p>
          {soon.length > 0 && (
            <>
              <h3 className="mt-3 text-label font-semibold text-ink-secondary">곧 시작하는 행사</h3>
              <ul className="divide-y divide-line">
                {soon.map((e) => (
                  <li key={e.id}>
                    <EventRow e={e} today={today} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {list.map((e) => (
            <li key={e.id}>
              <EventRow e={e} today={today} />
            </li>
          ))}
        </ul>
      )}
      <CardFooter>
        <MoreButton open={all} hidden={events.length - t.show} onToggle={() => setAll((v) => !v)} />
        <EventsSource data={d} />
      </CardFooter>
      {long.length > 0 && (
        <Link href="/events#ev-long" className="mt-1 flex min-h-11 items-center gap-1.5 border-t border-line pt-2 text-caption font-medium text-sea">
          <Palette size={16} strokeWidth={1.75} aria-hidden /> 상설·장기 전시 {long.length}개 · 행사 탭에서 보기
        </Link>
      )}
      {rest > 0 && (
        <Link href="/events" className="flex min-h-11 items-center text-caption font-medium text-sea">
          {variant === "now" ? `다가오는 행사 ${rest}개 · 행사 탭에서 보기` : `다른 행사 ${rest}개 · 행사 탭에서 전체 보기`}
        </Link>
      )}
    </Card>
  );
}
