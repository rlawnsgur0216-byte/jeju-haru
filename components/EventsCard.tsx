"use client";
// 이번 주 제주 행사: 한국관광공사 행사정보(제주 전체). 날짜 배지(진행 중·D-3)를 붙이고, 누르면 '대한민국 구석구석'에서 자세히 본다.
import { useState } from "react";
import { CalendarHeart, ExternalLink, MapPin } from "lucide-react";
import { dayOfWeek, formatMonthDay, formatRange, WEEKDAYS, type Ymd } from "@/lib/date";
import { eventBadge } from "@/lib/events/parse";
import { Card, Chip, DemoChip, ErrorState, LoadingBlock, RefreshButton } from "./ui";
import { useEvents } from "./hooks";

const SHOW = 4;

function dateText(start: Ymd, end: Ymd) {
  return start === end ? `${formatMonthDay(start)}(${WEEKDAYS[dayOfWeek(start)]})` : formatRange(start, end);
}

export function EventsCard({ today, enabled = true }: { today: Ymd; enabled?: boolean }) {
  const ev = useEvents(enabled);
  const [all, setAll] = useState(false);

  if (ev.status === "loading") return <LoadingBlock label="제주 행사 불러오는 중…" className="mt-5 h-[132px] rounded-r20" />;

  const title = (
    <div className="flex items-center justify-between gap-2">
      <h2 id="events-title" className="flex items-center gap-2 text-heading">
        <CalendarHeart size={20} strokeWidth={1.75} className="text-sea" aria-hidden /> 다가오는 제주 행사
      </h2>
      <span className="flex items-center gap-1">
        {ev.data?.mode === "demo" && <DemoChip />}
        {ev.data?.mode === "live" && !ev.data.verified && <Chip tone="warn">확인 필요</Chip>}
        {ev.status === "stale" && <Chip tone="warn">이전 자료</Chip>}
        <RefreshButton label="제주 행사" busy={ev.refreshing} onClick={ev.retry} className="-my-2" />
      </span>
    </div>
  );

  if (ev.status === "error")
    return (
      <Card className="mt-5 px-5 py-4" aria-labelledby="events-title">
        {title}
        <ErrorState title="행사 정보를 불러오지 못했어요" body={ev.error} onRetry={ev.retry} />
      </Card>
    );

  const d = ev.data;
  const list = all ? d.events : d.events.slice(0, SHOW);
  const at = new Date(d.fetchedAt).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
  return (
    <Card className="mt-5 px-5 py-4" aria-labelledby="events-title">
      {title}
      {(d.notice || ev.status === "stale") && <p className="mt-1 text-caption text-warn">{d.notice ?? ev.error}</p>}
      {d.events.length === 0 ? (
        <p className="mt-2 text-body text-ink-secondary">앞으로 2주 안에 등록된 제주 행사가 없어요.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {list.map((e) => {
            const b = eventBadge(e, today);
            return (
              <li key={e.id}>
                <a href={e.link} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-start gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-medium">{e.title}</span>
                    <span className="block font-num text-caption text-ink-secondary">{dateText(e.start, e.end)}</span>
                    {e.addr && (
                      <span className="mt-0.5 flex items-center gap-1 text-caption text-ink-secondary">
                        <MapPin size={14} strokeWidth={1.75} className="shrink-0" aria-hidden />
                        <span className="truncate">{e.addr}</span>
                      </span>
                    )}
                  </span>
                  <Chip tone={b.tone}>{b.label}</Chip>
                  <ExternalLink size={16} strokeWidth={1.75} className="mt-1 shrink-0 text-ink-tertiary" aria-hidden />
                  <span className="sr-only">대한민국 구석구석에서 자세히 보기(새 창)</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {d.events.length > SHOW && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="inline-flex min-h-11 items-center text-caption font-medium text-sea">
          {all ? "접기" : `${d.events.length - SHOW}개 더 보기`}
        </button>
      )}
      <p className="mt-1 text-caption text-ink-secondary">
        <a href={d.source.url} target="_blank" rel="noopener noreferrer" className="underline">
          {d.source.name}
        </a>{" "}
        · 오늘 {at} 확인 · 일정은 바뀔 수 있으니 공식 안내를 확인하세요.
      </p>
    </Card>
  );
}
