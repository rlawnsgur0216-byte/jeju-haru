"use client";
// 생활 단어 정답 카드: "스티로폼", "배출", "장날", "행사"처럼 앱 자료로 바로 답할 수 있는 검색어면 장소 결과 위에 먼저 보여 준다.
// 배출은 data/waste-rules.json, 장날은 data/markets.json, 행사는 /api/events 자료를 그대로 쓰고 새 규칙을 만들지 않는다.
import Link from "next/link";
import { CalendarHeart, ChevronRight, Store, Trash2 } from "lucide-react";
import { addDays, dayOfWeek, formatMonthDay, kst, WEEKDAYS, type Ymd } from "@/lib/date";
import { disposalNow, itemById, nextDayFor, wasteForDate } from "@/lib/waste";
import { marketsOn, upcomingDates, marketData } from "@/lib/markets";
import { ongoingEvents, upcomingEvents, weekendEvents } from "@/lib/events/parse";
import type { AnswerTopic } from "@/lib/search/keywords";
import { placeById, type Place } from "@/lib/locations";
import { useStay } from "../useStay";
import type { EventsPayload } from "@/lib/events/types";
import { Card, VerifyChip } from "../ui";
import { SourceNote } from "../SourceNote";

/** 숙소 동네가 있으면 지도가 그 동네로 열리므로 글자도 맞춘다 */
function CleanhouseLink({ place }: { place: Place }) {
  const { stay } = useStay();
  const home = placeById(stay.home);
  return <MoreLink href="/map">{home ? `숙소 동네(${home.name})` : place.name} 근처 클린하우스 보기</MoreLink>;
}

const dayText = (d: Ymd) => `${formatMonthDay(d)}(${WEEKDAYS[dayOfWeek(d)]})`;

function Source({ name, verified, lastVerified, url }: { name: string; verified: boolean; lastVerified?: string; url?: string | null }) {
  return (
    <SourceNote className="mt-1" badge={<VerifyChip verified={verified} />}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {lastVerified && <span>마지막 확인 {lastVerified}</span>}
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {name}
          </a>
        ) : (
          <span>{name}</span>
        )}
      </p>
    </SourceNote>
  );
}

function Shell({ icon: I, title, children }: { icon: typeof Trash2; title: string; children: React.ReactNode }) {
  return (
    <Card className="mt-3 border-sea bg-sea-soft px-4 py-3" aria-labelledby="answer-title">
      <h2 id="answer-title" className="flex items-center gap-2 text-label font-semibold text-sea">
        <I size={16} strokeWidth={1.75} aria-hidden /> {title}
      </h2>
      {children}
    </Card>
  );
}

function MoreLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mt-1 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea">
      {children} <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
    </Link>
  );
}

export function AnswerCard({ topic, now, place, events }: { topic: AnswerTopic; now: Date; place: Place; events: EventsPayload | null }) {
  const today = kst(now).ymd;

  if (topic.kind === "waste-item" || topic.kind === "waste") {
    const d = disposalNow(now);
    const day = wasteForDate(d.date, place.city);
    const rule = day.rule;
    if (!rule)
      return (
        <Shell icon={Trash2} title="오늘 배출">
          <p className="mt-1 text-body text-ink-primary">이 날짜에 맞는 배출 규칙이 없어요. 확인 필요.</p>
          <MoreLink href="/map">근처 클린하우스 보기</MoreLink>
        </Shell>
      );
    const when = d.status === "open-overnight" ? "지금(전날 요일 기준, 오전 4시까지)" : d.date === today ? `오늘 ${dayText(today)}` : dayText(d.date);
    let main: string;
    let sub: string | null = null;
    if (topic.kind === "waste-item") {
      const item = itemById(topic.itemId);
      const label = item?.chip ?? "이 품목";
      const ok = day.allowed.some((i) => i.id === topic.itemId);
      const unverified = day.unverifiedChips.includes(label);
      if (ok) {
        main = `${when} ${label} 배출 가능`;
        sub = d.status === "open-overnight" ? rule.hours.note : d.status === "open" ? "지금 낼 수 있어요 · 다음 날 오전 4시까지" : "오후 3시부터 다음 날 오전 4시까지";
      } else {
        const next = nextDayFor(topic.itemId, addDays(d.date, 1), place.city);
        main = `${when}은 ${label}을(를) 낼 수 없어요`;
        sub = next ? `다음은 ${dayText(next)} 오후 3시부터` : "다음 배출일을 찾지 못했어요. 확인 필요.";
      }
      if (unverified) sub = `${sub ?? ""} · ${label} 요일은 확인 필요`;
    } else {
      main = `${when} 낼 수 있어요: ${day.allowedChips.join(", ") || "없음"}`;
      sub = "오후 3시부터 다음 날 오전 4시까지";
    }
    return (
      <Shell icon={Trash2} title="배출 정답">
        <p className="mt-1 text-body font-medium text-ink-primary">{main}</p>
        {sub && <p className="text-caption text-ink-secondary">{sub}</p>}
        <CleanhouseLink place={place} />
        <Source name={rule.source_name} verified={rule.verified} lastVerified={rule.last_verified} url={rule.source_url} />
      </Shell>
    );
  }

  if (topic.kind === "market") {
    const open = marketsOn(today);
    const next = open.length
      ? []
      : marketData.markets
          .map((m) => ({ m, d: upcomingDates(m, addDays(today, 1), 1)[0] }))
          .filter((x) => x.d)
          .sort((a, b) => a.d!.localeCompare(b.d!))
          .slice(0, 2);
    return (
      <Shell icon={Store} title="오늘 장날">
        <p className="mt-1 text-body font-medium text-ink-primary">
          {open.length ? `오늘 ${dayText(today)} 열리는 장: ${open.map((o) => o.market.name).join(", ")}` : `오늘 ${dayText(today)}은 열리는 오일장이 없어요`}
        </p>
        {next.length > 0 && <p className="text-caption text-ink-secondary">다음 장: {next.map((x) => `${x.m.name} ${dayText(x.d!)}`).join(" · ")}</p>}
        <MoreLink href="/market">오일장 달력 보기</MoreLink>
        {open.length > 0 ? (
          open.map((o) => <Source key={o.market.id} name={`${o.market.name} · ${o.market.source_name}`} verified={o.market.verified} lastVerified={o.market.last_verified} url={o.market.source_url} />)
        ) : (
          <p className="mt-2 text-label text-ink-secondary">장날 출처는 오일장 달력의 시장별 안내를 확인하세요.</p>
        )}
      </Shell>
    );
  }

  // 행사
  if (!events)
    return (
      <Shell icon={CalendarHeart} title="제주 행사">
        <p className="mt-1 text-body text-ink-secondary">행사 정보를 확인하지 못했어요.</p>
        <MoreLink href="/events">행사 탭에서 보기</MoreLink>
      </Shell>
    );
  const now_ = ongoingEvents(events.events, today).length;
  const soon = upcomingEvents(events.events, today).length;
  const wk = weekendEvents(events.events, today).length;
  return (
    <Shell icon={CalendarHeart} title="제주 행사">
      <p className="mt-1 text-body font-medium text-ink-primary">지금 열리는 행사 {now_}개 · 이번 주말 {wk}개 · 곧 시작 {soon}개</p>
      <MoreLink href="/events">행사 탭에서 보기</MoreLink>
      <Source name="한국관광공사·한국문화정보원 행사 자료" verified={events.mode === "live"} />
    </Shell>
  );
}
