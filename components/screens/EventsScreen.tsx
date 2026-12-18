"use client";
// 행사 탭: 앞으로 60일 제주 행사. '전체 | 이번 주말' 칩. 전체는 지금 열리는 행사 → 이번 주에 시작 → 그 뒤에 시작 → 상설·장기 전시 순.
// 행사가 없는 칸에는 빈 안내만 두지 않고 곧 시작하는 행사를 대신 보여 준다.
// 위쪽 '오일장 | 행사' 전환으로 장터와 한 탭. 다녀온 사람들의 글은 커뮤니티 탭으로 옮김(2026-12-18).
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MarketEventsSwitch } from "../MarketEventsSwitch";
import { CalendarHeart, Palette, PartyPopper, Sun } from "lucide-react";
import { addDays, formatRange, kst, type Ymd } from "@/lib/date";
import { isLongRun, ongoingEvents, soonEvents, upcomingEvents, weekendEvents, weekendRange } from "@/lib/events/parse";
import type { JejuEvent } from "@/lib/events/types";
import { Card, ErrorState, LoadingBlock, PageHeader, RefreshButton } from "../ui";
import { EventRow, EventsSource, EventsStatusChips } from "../EventsCard";
import { useEvents, useNow } from "../hooks";

const SHOW = 8;

function Section({ id, icon: I, title, empty, events, today, fallback = [] }: { id: string; icon: typeof PartyPopper; title: string; empty: string; events: JejuEvent[]; today: Ymd; fallback?: JejuEvent[] }) {
  const [all, setAll] = useState(false);
  const list = all ? events : events.slice(0, SHOW);
  return (
    <Card className="mt-3 px-5 py-4" aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-2 text-heading">
        <I size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> {title}
        <span className="font-num text-caption font-normal text-ink-secondary">{events.length}개</span>
      </h2>
      {events.length === 0 ? (
        <>
          <p className="mt-2 text-body text-ink-secondary">{empty}</p>
          {fallback.length > 0 && (
            <>
              <h3 className="mt-3 text-label font-semibold text-ink-secondary">대신, 곧 시작하는 행사</h3>
              <ul className="divide-y divide-line">
                {fallback.map((e) => (
                  <li key={e.id}>
                    <EventRow e={e} today={today} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {list.map((e) => (
            <li key={e.id}>
              <EventRow e={e} today={today} />
            </li>
          ))}
        </ul>
      )}
      {events.length > SHOW && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="inline-flex min-h-11 items-center text-caption font-medium text-sea">
          {all ? "접기" : `${events.length - SHOW}개 더 보기`}
        </button>
      )}
    </Card>
  );
}

export function EventsScreen() {
  const now = useNow();
  const [view, setView] = useState<"all" | "weekend">("all");
  const ev = useEvents(!!now);
  const params = useSearchParams();
  const router = useRouter();
  // 예전 주소(/events?tab=reviews)로 들어오면 커뮤니티로 보낸다
  useEffect(() => {
    if (params.get("tab") === "reviews") router.replace("/community");
  }, [params, router]);

  if (!now || ev.status === "loading") {
    return (
      <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
        <PageHeader eyebrow=" " title="제주 행사" />
        <MarketEventsSwitch current="events" />
        <LoadingBlock label="제주 행사 불러오는 중…" className="mt-3 h-[200px] rounded-r20" />
      </main>
    );
  }
  const today = kst(now).ymd;
  const header = (
    <PageHeader
      eyebrow={ev.data ? `${formatRange(ev.data.from, ev.data.to)} · 제주 전체` : "제주 전체"}
      title="제주 행사"
      right={
        <span className="flex items-center gap-1">
          <EventsStatusChips data={ev.data} stale={ev.status === "stale"} />
          <RefreshButton label="제주 행사" busy={ev.refreshing} onClick={ev.retry} />
        </span>
      }
    />
  );

  if (ev.status === "error") {
    return (
      <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
        {header}
        <MarketEventsSwitch current="events" />
        <Card className="mt-3">
          <ErrorState title="행사 정보를 불러오지 못했어요" body={ev.error} onRetry={ev.retry} />
        </Card>
      </main>
    );
  }

  const d = ev.data;
  const weekEnd = addDays(today, 6);
  const upcoming = upcomingEvents(d.events, today);
  const soon = soonEvents(d.events, today);
  const wk = weekendRange(today);
  const ongoing = ongoingEvents(d.events, today);
  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      {header}
      <MarketEventsSwitch current="events" />
      {(d.notice || ev.status === "stale") && <p className="mt-3 text-caption text-warn">{d.notice ?? ev.error}</p>}
      <div role="group" aria-label="행사 보기" className="mt-3 flex gap-2">
        {(
          [
            ["all", "전체"],
            ["weekend", `이번 주말 ${formatRange(wk.from, wk.to)}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`min-h-11 rounded-full border px-4 text-body whitespace-nowrap ${view === id ? "border-sea bg-sea-soft font-medium text-sea" : "border-line bg-bg-raised text-ink-secondary"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "weekend" ? (
        <Section id="ev-weekend" icon={Sun} title="이번 주말에 열려요" empty="이번 주말에 열리는 행사가 없어요." events={weekendEvents(d.events, today)} today={today} fallback={soon} />
      ) : (
        <>
          <Section id="ev-now" icon={PartyPopper} title="지금 열리는 행사" empty="오늘 진행 중인 행사가 없어요." events={ongoing.filter((e) => !isLongRun(e))} today={today} fallback={soon} />
          <Section id="ev-week" icon={CalendarHeart} title="이번 주에 시작" empty="이번 주에 새로 시작하는 행사가 없어요." events={upcoming.filter((e) => e.start <= weekEnd)} today={today} />
          <Section id="ev-later" icon={CalendarHeart} title="그 뒤에 시작" empty="다음 주 이후 등록된 행사가 아직 없어요." events={upcoming.filter((e) => e.start > weekEnd)} today={today} />
          {ongoing.some(isLongRun) && <Section id="ev-long" icon={Palette} title="상설·장기 전시" empty="" events={ongoing.filter(isLongRun)} today={today} />}
        </>
      )}
      <div className="mt-2 px-1">
        <EventsSource data={d} />
      </div>
    </main>
  );
}
