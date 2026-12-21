"use client";
// 알림 화면(오늘 화면 벨 → /alerts): 새 알림 · 공지사항 · 이번 주 행사.
// 새 알림은 묶음으로 나눈다: 기상 특보 → 관심 등록(하트) → 오늘 생활 정보(참고: 배출·장날) → 이번 주 행사(참고).
// 벨 숫자(배지)는 특보·예비특보·관심 등록만 센다(lib/alerts isImportant, 바꾸지 않음).
// 휴대폰 알림(웹 푸시)은 관심 일정 하루 전과 당일에, 켠 기기에만 보낸다(PushSettings). 읽음 표시는 기기에만 남긴다.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BellRing, CalendarHeart, Heart, ChevronRight, ExternalLink, Megaphone, Store, Trash2 } from "lucide-react";
import { markSeen, NOTICES, readSeen, type AppAlert } from "@/lib/alerts";
import { addDays, formatMonthDay, kst, parseYmd } from "@/lib/date";
import { BackLink } from "../BackLink";
import { alertsFor } from "../alerts";
import { useInterests } from "../Interests";
import { EventRow, EventsSource, EventsStatusChips } from "../EventsCard";
import { usePlace } from "../PlaceProvider";
import { useEvents, useNow, useSea } from "../hooks";
import { Card, EmptyState, ErrorState, LoadingBlock, Notice } from "../ui";
import { PushSettings } from "../PushSettings";
import { MoreButton, useMore } from "../MoreButton";
import { SourceNote } from "../SourceNote";

type Tab = "new" | "notice" | "events";
const TABS: { id: Tab; label: string }[] = [
  { id: "new", label: "새 알림" },
  { id: "notice", label: "공지사항" },
  { id: "events", label: "이번 주 행사" },
];

const ICON: Record<AppAlert["kind"], typeof BellRing> = { 특보: AlertTriangle, 예비특보: AlertTriangle, 관심: Heart, 행사: CalendarHeart, 장날: Store, 배출: Trash2 };
const TONE: Record<AppAlert["tone"], string> = {
  risk: "bg-risk text-on-brand",
  warn: "bg-risk-soft text-risk",
  sea: "bg-sea-soft text-sea",
  ok: "bg-ok-soft text-ok",
};

export function AlertsScreen() {
  const now = useNow();
  const { place, ready } = usePlace();
  const sea = useSea(place.id, ready);
  const ev = useEvents(ready);
  const [tab, setTab] = useState<Tab>("new");
  const { list: interests } = useInterests();
  const alerts = useMemo(() => alertsFor(now, sea.data, ev.data, interests), [now, sea.data, ev.data, interests]);
  // 처음 열었을 때 안 읽었던 것에 '새' 점을 남기고, 자료가 다 오면 읽음으로 표시
  const seenAtOpen = useRef<Set<string> | null>(null);
  const [, force] = useState(0);
  useEffect(() => {
    if (seenAtOpen.current === null) {
      seenAtOpen.current = readSeen();
      force((n) => n + 1);
    }
  }, []);
  const settled = sea.status !== "loading" && ev.status !== "loading";
  useEffect(() => {
    if (settled) markSeen([...alerts.map((a) => a.id), ...NOTICES.map((n) => `notice:${n.id}`)]);
  }, [settled, alerts]);
  const isNew = (id: string) => seenAtOpen.current !== null && !seenAtOpen.current.has(id);

  return (
    <main id="main" className="flex flex-col gap-3 px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <header className="pt-2">
        <BackLink fallback="/" />
        <h1 className="text-title-l">알림</h1>
        <p className="text-caption text-ink-secondary">앱 안 알림이에요 · 관심 일정은 휴대폰 알림으로도 받을 수 있어요</p>
      </header>
      <PushSettings compact />

      <div role="tablist" aria-label="알림 종류" className="grid grid-cols-3 gap-1 rounded-full bg-bg-sunken p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`flex min-h-11 items-center justify-center rounded-full text-body ${tab === t.id ? "bg-deep font-medium text-on-deep" : "text-ink-secondary"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-3">
        {tab === "new" && <NewAlerts alerts={alerts} isNew={isNew} seaStatus={sea.status} seaError={sea.error} onRetry={sea.retry} loadingEvents={ev.status === "loading"} />}
        {tab === "notice" && <Notices isNew={isNew} />}
        {tab === "events" && <WeekEvents ev={ev} now={now} />}
      </section>
    </main>
  );
}

function AlertRow({ a, isNew, clamp = false }: { a: AppAlert; isNew: boolean; clamp?: boolean }) {
  const I = ICON[a.kind];
  const external = a.href?.startsWith("http");
  const inner = (
    <>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${TONE[a.tone]}`}>
        <I size={20} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-label text-ink-secondary">
          {a.kind}
          {isNew && (
            <span className="inline-flex items-center gap-1 font-medium text-risk">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-risk" /> 새 알림
            </span>
          )}
        </span>
        <span className="block text-body font-medium">{a.title}</span>
        <span className={`text-caption text-ink-secondary ${clamp ? "line-clamp-2" : "block"}`}>{a.body}</span>
      </span>
      {a.href && (external ? <ExternalLink size={16} strokeWidth={1.75} className="mt-1 shrink-0 text-ink-tertiary" aria-hidden /> : <ChevronRight size={18} strokeWidth={1.75} className="mt-1 shrink-0 text-ink-tertiary" aria-hidden />)}
    </>
  );
  const cls = "flex min-h-11 items-start gap-3 py-3";
  if (!a.href) return <div className={cls}>{inner}</div>;
  return external ? (
    <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>
      {inner}
      <span className="sr-only">(새 창)</span>
    </a>
  ) : (
    <Link href={a.href} className={cls}>
      {inner}
    </Link>
  );
}

const GROUPS: { id: string; title: string; note?: string; kinds: AppAlert["kind"][]; counts: boolean; empty?: string }[] = [
  { id: "warn", title: "기상 특보", kinds: ["특보", "예비특보"], counts: true },
  { id: "fav", title: "관심 등록", note: "하트 누른 행사·시장", kinds: ["관심"], counts: true, empty: "하트를 누른 행사·시장 중 내일이나 오늘 열리는 것이 없어요." },
  { id: "daily", title: "오늘 생활 정보(참고)", note: "벨 숫자에 세지 않아요", kinds: ["배출", "장날"], counts: false },
  { id: "events", title: "이번 주 행사(참고)", note: "관심 등록하지 않은 행사", kinds: ["행사"], counts: false },
];

function NewAlerts({ alerts, isNew, seaStatus, seaError, onRetry, loadingEvents }: { alerts: AppAlert[]; isNew: (id: string) => boolean; seaStatus: string; seaError: string | null; onRetry: () => void; loadingEvents: boolean }) {
  return (
    <>
      {seaStatus === "loading" && <LoadingBlock label="기상특보 불러오는 중…" className="h-16 rounded-r20" />}
      {seaStatus === "error" && (
        <Card>
          <ErrorState title="기상특보를 불러오지 못했어요" body={`${seaError ?? ""} 특보는 기상청 날씨누리에서도 확인할 수 있어요.`} onRetry={onRetry} />
        </Card>
      )}
      {seaStatus === "stale" && <Notice tone="warn">{seaError}</Notice>}
      {loadingEvents && <LoadingBlock label="행사 불러오는 중…" className="h-16 rounded-r20" />}
      {alerts.length === 0 ? (
        <Card>
          <EmptyState title="새 알림이 없어요" body="특보가 나거나 장날·행사가 있으면 여기에 모아 보여 드려요." />
        </Card>
      ) : (
        GROUPS.map((g) => {
          const list = alerts.filter((a) => g.kinds.includes(a.kind));
          if (!list.length && !g.empty) return null;
          return (
            <section key={g.id} aria-labelledby={`grp-${g.id}`}>
              <h2 id={`grp-${g.id}`} className="px-1 pb-1.5 text-label font-semibold text-ink-secondary">
                {g.title}
                {g.note && <span className="font-normal"> · {g.note}</span>}
              </h2>
              <Card className="px-4 py-1">
                {list.length ? (
                  <AlertGroupList list={list} counts={g.counts} isNew={isNew} />
                ) : (
                  <p className="py-3 text-caption text-ink-secondary">{g.empty}</p>
                )}
              </Card>
            </section>
          );
        })
      )}
      <SourceNote className="px-1">특보는 기상청 특보현황, 행사는 한국관광공사·한국문화정보원(공식 안내 연결은 비짓제주), 장날·배출은 제주도청 기준이에요.</SourceNote>
    </>
  );
}

/** 알림 묶음 목록: 기본은 앞 3개만(간략히), 버튼으로 전부 */
function AlertGroupList({ list, counts, isNew }: { list: AppAlert[]; counts: boolean; isNew: (id: string) => boolean }) {
  const more = useMore(list, 3);
  return (
    <>
      <ul className="divide-y divide-line">
        {more.shown.map((a) => (
          <li key={a.id}>
            <AlertRow a={a} isNew={counts && isNew(a.id)} clamp={!more.open} />
          </li>
        ))}
      </ul>
      <MoreButton open={more.open} hidden={more.hidden || (list.some((a) => a.body.length > 60) ? 1 : 0)} onToggle={more.toggle} label={more.hidden ? undefined : "자세히 보기"} />
    </>
  );
}

function Notices({ isNew }: { isNew: (id: string) => boolean }) {
  if (!NOTICES.length)
    return (
      <Card>
        <EmptyState title="공지사항이 없어요" />
      </Card>
    );
  return (
    <Card className="px-4 py-1">
      <ul className="divide-y divide-line">
        {NOTICES.map((n) => {
          const { month, day } = parseYmd(n.date);
          const body = (
            <>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sea-soft text-sea">
                <Megaphone size={20} strokeWidth={1.75} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 font-num text-label text-ink-secondary">
                  {month}.{day}
                  {isNew(`notice:${n.id}`) && <span className="font-sans font-medium text-risk">· 새 공지</span>}
                </span>
                <span className="block text-body font-medium">{n.title}</span>
                <span className="block text-caption text-ink-secondary">{n.body}</span>
              </span>
              {n.href && <ChevronRight size={18} strokeWidth={1.75} className="mt-1 shrink-0 text-ink-tertiary" aria-hidden />}
            </>
          );
          return (
            <li key={n.id}>
              {n.href ? (
                <Link href={n.href} className="flex min-h-11 items-start gap-3 py-3">
                  {body}
                </Link>
              ) : (
                <div className="flex items-start gap-3 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function WeekEvents({ ev, now }: { ev: ReturnType<typeof useEvents>; now: Date | null }) {
  if (ev.status === "loading" || !now) return <LoadingBlock label="이번 주 행사 불러오는 중…" className="h-[132px] rounded-r20" />;
  if (ev.status === "error")
    return (
      <Card>
        <ErrorState title="행사 정보를 불러오지 못했어요" body={ev.error} onRetry={ev.retry} />
      </Card>
    );
  const today = kst(now).ymd;
  const last = addDays(today, 6);
  // 이번 주(오늘~6일 뒤)에 하루라도 열리는 행사, 시작이 가까운 순
  const list = ev.data.events.filter((e) => e.start <= last && e.end >= today).sort((a, b) => (a.start < today ? today : a.start).localeCompare(b.start < today ? today : b.start) || a.end.localeCompare(b.end));
  return (
    <Card className="px-5 py-4" aria-labelledby="week-ev-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="week-ev-title" className="text-heading">
          {formatMonthDay(today)} – {formatMonthDay(last)}
        </h2>
        <span className="flex items-center gap-1">
          <EventsStatusChips data={ev.data} stale={ev.status === "stale"} />
        </span>
      </div>
      {list.length === 0 ? (
        <p className="mt-2 text-body text-ink-secondary">이번 주에 열리는 제주 행사가 없어요.</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {list.slice(0, 12).map((e) => (
            <li key={e.id}>
              <EventRow e={e} today={today} />
            </li>
          ))}
        </ul>
      )}
      <Link href="/events" className="mt-1 inline-flex min-h-11 items-center text-caption font-medium text-sea">
        행사 탭에서 전체 보기
      </Link>
      <EventsSource data={ev.data} />
    </Card>
  );
}
