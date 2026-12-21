"use client";
import { useEffect, useMemo, useState } from "react";
import { LogoMark } from "../Logo";
import Link from "next/link";
import { MapPin, Sparkles, Store, Trash2, Wind } from "lucide-react";
import { dayOfWeek, formatClock, formatMonthDay, kst, WEEKDAYS } from "@/lib/date";
import { wasteForDate, disposalWindow, verifyAge } from "@/lib/waste";
import { marketsOn, daysLabel, upcomingDates, marketData, splitNearby, kmLabel, dday, NEARBY_KM } from "@/lib/markets";
import { oneLiner } from "@/lib/oneLiner";
import { fmtWind, windText } from "@/lib/wind";
import type { Place } from "@/lib/locations";
import { COND_LABEL, WIND_STRONG, type WeatherPayload } from "@/lib/weather/types";
import { Card, Chip, DemoChip, ErrorState, IconTile, LoadingBlock, Notice, RefreshButton, RowLink, Spinner, VerifyChip } from "../ui";
import { WeatherIcon } from "../WeatherIcon";
import { PlacePhoto } from "../PlacePhoto";
import { useInterests } from "../Interests";
import { PlacePicker } from "../PlacePicker";
import { usePlace } from "../PlaceProvider";
import { useEvents, useNow, useSea, useWeather } from "../hooks";
import { SeaCard, SkyFacts, WarningBanner, WindFeelLine } from "../sea";
import { OutingToday, NearbySpots, SEA_GROUPS } from "../OutingToday";
import { EventsCard } from "../EventsCard";
import { alertsFor, NotificationBell } from "../alerts";
import { MyMonthCard } from "../MyMonthCard";
import { NoticeBanner } from "../NoticeBanner";
import { MyTodoCard } from "../MyTodoCard";

type TodayTab = "today" | "todo";
const TAB_KEY = "jh.todayTab";
const TABS: { id: TodayTab; label: string }[] = [
  { id: "today", label: "오늘의 정보" },
  { id: "todo", label: "오늘의 일정" },
];

/** 장·행사 탭 위쪽 전환과 같은 모양. 고른 탭은 이 탭(세션) 동안 기억한다 */
function TodayTabs({ tab, onChange }: { tab: TodayTab; onChange: (t: TodayTab) => void }) {
  return (
    <div role="tablist" aria-label="오늘 화면 고르기" className="grid grid-cols-2 gap-1 rounded-full bg-bg-sunken p-1">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`today-tab-${t.id}`}
          aria-selected={tab === t.id}
          aria-controls={`today-panel-${t.id}`}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              const next = TABS[(TABS.findIndex((x) => x.id === tab) + 1) % TABS.length].id;
              onChange(next);
              document.getElementById(`today-tab-${next}`)?.focus();
            }
          }}
          tabIndex={tab === t.id ? 0 : -1}
          className={`flex min-h-11 items-center justify-center rounded-full text-body ${tab === t.id ? "bg-warn-soft font-semibold text-ink-primary shadow-card" : "text-ink-secondary"}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** 로고 아래 한 줄 소개(바꾸려면 여기만 고치면 된다) */
const TAGLINE = "제주에 머무는 하루, 필요한 정보를 한눈에";

export function TodayScreen() {
  const now = useNow();
  const { place, ready } = usePlace();
  const weather = useWeather(place.id, ready);
  const sea = useSea(place.id, ready);
  const events = useEvents(ready);
  const { list: interests } = useInterests();
  const [tab, setTab] = useState<TodayTab>("today");
  useEffect(() => {
    try {
      if (sessionStorage.getItem(TAB_KEY) === "todo") setTab("todo");
    } catch {
      /* 저장소를 못 쓰면 기본 탭 */
    }
  }, []);
  const pick = (t: TodayTab) => {
    setTab(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {
      /* 무시 */
    }
  };
  const alerts = useMemo(() => alertsFor(now, sea.data, events.data, interests), [now, sea.data, events.data, interests]);

  return (
    <main id="main" className="flex flex-col gap-3 px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <header className="pt-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="flex items-center gap-2 font-hangul-old text-title-l whitespace-nowrap text-ink-primary xs:text-brand">
            <LogoMark size={36} className="-mt-1 shrink-0" />
            제주 ᄒᆞ루<span className="sr-only"> · 오늘의 제주</span>
          </h1>
          <span className="flex items-center gap-1">
            <PlacePicker />
            <NotificationBell alerts={alerts} />
          </span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <p className="min-w-0 break-keep text-body font-semibold text-sea-mid">{TAGLINE}</p>
          <p className="shrink-0 font-num text-caption text-ink-secondary">{now ? `${formatMonthDay(kst(now).ymd)}(${WEEKDAYS[dayOfWeek(kst(now).ymd)]})` : ""}</p>
        </div>
      </header>

      {/* 맨 위는 자연재해 관련 특보·예비특보만(붉은 테두리). 없으면 아무것도 없이 날씨 카드가 맨 위 */}
      <WarningBanner sea={sea} now={now} />
      <Hero state={weather} sea={sea} />
      {now && <NoticeBanner now={now} />}
      <TodayTabs tab={tab} onChange={pick} />
      {tab === "today" ? (
        <div id="today-panel-today" role="tabpanel" aria-labelledby="today-tab-today" className="flex flex-col gap-3">
          {now ? <WasteCard now={now} /> : <LoadingBlock label="오늘 배출 불러오는 중…" className="h-[124px] rounded-r20" />}
          {now ? <MarketCard now={now} place={place} /> : <LoadingBlock label="오늘 열리는 장 불러오는 중…" className="h-[112px] rounded-r20" />}
          {/* 입도일 카드: 탭 전환이 이 카드 자리에 들어가서(2026-12-21) 첫 화면의 배출·장 카드 아래로 옮김 */}
          {now && <MyMonthCard now={now} place={place} />}
          {now ? <EventsCard variant="now" today={kst(now).ymd} enabled={ready} className="" /> : <LoadingBlock label="제주 행사 불러오는 중…" className="h-[132px] rounded-r20" />}
          <OutingToday place={place} weather={weather} sea={sea} now={now} />
          <SeaCard sea={sea} onRetry={sea.retry}>
            <h3 className="mt-2 text-label font-semibold text-ink-secondary">근처 바다 가볼 곳</h3>
            <NearbySpots place={place} groups={SEA_GROUPS} note="해변·해안도로는 물때와 바람을 보고 다녀오세요." />
          </SeaCard>
        </div>
      ) : (
        <div id="today-panel-todo" role="tabpanel" aria-labelledby="today-tab-todo">
          {now ? <MyTodoCard today={kst(now).ymd} now={now} place={place} weather={weather} sea={sea} /> : <LoadingBlock label="오늘 할 일 불러오는 중…" className="h-[160px] rounded-r20" />}
        </div>
      )}
    </main>
  );
}

function Hero({ state, sea }: { state: ReturnType<typeof useWeather>; sea: ReturnType<typeof useSea> }) {
  if (state.status === "loading") {
    return (
      <div className="flex h-[272px] items-center justify-center rounded-r28 bg-deep p-5" aria-busy="true">
        <Spinner tone="deep" label="날씨 불러오는 중…" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <Card>
        <ErrorState title="날씨를 불러오지 못했어요" body={`${state.error} 잠시 후 다시 시도해 주세요.`} onRetry={state.retry} />
      </Card>
    );
  }
  const w = state.data;
  return (
    <>
      {state.status === "stale" && <Notice tone="warn">{state.error} (받은 시각 {receivedAt(w)})</Notice>}
      <HeroCard w={w} sea={sea} onRefresh={state.retry} refreshing={state.refreshing} />
    </>
  );
}

function receivedAt(w: WeatherPayload) {
  const k = kst(new Date(w.fetchedAt));
  return `${formatMonthDay(k.ymd)} ${formatClock(k.hour, k.minute)}`;
}

function HeroCard({ w, sea, onRefresh, refreshing }: { w: WeatherPayload; sea: ReturnType<typeof useSea>; onRefresh: () => void; refreshing: boolean }) {
  const line = oneLiner(w, (sea.data?.warnings.data?.items ?? []).map((x) => x.name));
  const updated = kst(new Date(w.fetchedAt));
  const temp = w.now.temp;
  return (
    <section aria-labelledby="hero-title" className="rounded-r28 bg-deep px-5 pt-3.5 pb-3 text-on-deep" title={w.mode === "demo" ? "데모 데이터 · 실제 날씨 아님" : `${w.source.name} · ${w.issued.short ?? ""} 발표`}>
      <h2 id="hero-title" className="sr-only">
        {w.place.name} 날씨
      </h2>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label whitespace-nowrap text-on-deep-muted">
            <span>지금 · {formatClock(updated.hour, updated.minute)}</span>
            {w.mode === "demo" ? <DemoChip label="데모 날씨" /> : <span>· 기상청</span>}
          </p>
          <p className="font-num text-display-temp whitespace-nowrap" aria-label={`현재 기온 ${temp ?? "알 수 없음"}도`}>
            {temp ?? "–"}°
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 pt-1 text-right">
          <p className="flex items-center gap-2 text-heading">
            {COND_LABEL[w.now.cond]}
            <WeatherIcon cond={w.now.cond} size={28} decorative />
          </p>
          <p className="font-num text-caption text-on-deep-muted">
            최고 {w.today.tmax ?? "–"}° · 최저 {w.today.tmin ?? "–"}°
          </p>
          <SkyFacts sea={sea} />
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-label text-on-deep-muted">
          <Sparkles size={14} strokeWidth={1.75} className="text-gold" aria-hidden /> 오늘의 한 줄
        </p>
        <span className="-my-3 flex items-center gap-1">
          {line.windAlert === "warn" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-label font-semibold text-deep">
              <Wind size={14} strokeWidth={1.75} aria-hidden /> 강풍 주의
            </span>
          )}
          <RefreshButton tone="deep" label="날씨" busy={refreshing} onClick={onRefresh} className="-mr-2" />
        </span>
      </div>
      <p className="mt-1 text-body font-medium text-on-deep">{line.text}</p>
      <WindFeelLine now={w.now.wind} restMax={w.rest?.windMax ?? null} maxAt={w.rest?.windMaxAt ?? null} />

      <div className="mt-2.5 border-t border-on-deep/15 pt-2">
        <ol className="no-scrollbar -mx-1 flex snap-x overflow-x-auto text-center" aria-label="시간대별 예보(앞으로 24시간, 옆으로 넘겨 보기)" tabIndex={0}>
          {w.hourly.map((s) => (
            <li key={s.at} className="flex w-2/11 shrink-0 snap-start flex-col items-center gap-0.5">
              <span className="text-label text-on-deep-muted">{s.label}</span>
              <WeatherIcon cond={s.cond} size={22} className="text-on-deep" />
              <span className="font-num text-num-s">{s.temp ?? "–"}°</span>
              <span className={`font-num text-label ${s.wind !== null && s.wind >= WIND_STRONG ? "rounded-full bg-citrus-soft px-1.5 font-semibold text-citrus-ink" : "text-on-deep-muted"}`} aria-label={`풍속 초속 ${fmtWind(s.wind) ?? "알 수 없음"}미터`}>
                {windText(s.wind) ?? "–"}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function WasteCard({ now }: { now: Date }) {
  // 밤 12시 정각에 날짜가 바뀐다. 자정~오전 4시에는 전날 품목도 날짜를 밝혀 한 줄로 알린다
  const d = disposalWindow(now);
  const w = wasteForDate(d.date, "jeju-si");
  const prev = d.overnight ? wasteForDate(d.overnight.date, "jeju-si").homeAllowedChips : [];
  return (
    <Card className="px-4 pt-4 pb-4" aria-labelledby="waste-title">
      <div className="flex items-center justify-between">
        <h2 id="waste-title" className="flex items-center gap-2 text-heading">
          <Trash2 size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘 배출
        </h2>
        <span className="flex items-center gap-1">
          {w.rule && !w.rule.verified && <VerifyChip verified={false} />}
          <Link href="/map" className="-my-2 -mr-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-caption font-medium text-sea">
            <MapPin size={16} strokeWidth={1.75} aria-hidden /> 클린하우스 위치
          </Link>
        </span>
      </div>
      {w.rule && verifyAge(w.rule, kst(now).ymd).stale && (
        <p className="mt-1 text-label text-warn">
          마지막 확인 {verifyAge(w.rule, kst(now).ymd).days}일 전 ·{" "}
          {w.rule.source_url ? (
            <a href={w.rule.source_url} target="_blank" rel="noopener noreferrer" className="font-medium underline">
              공식 안내 확인<span className="sr-only">(새 창)</span>
            </a>
          ) : (
            "공식 안내 확인"
          )}
        </p>
      )}
      {!w.rule ? (
        <p className="mt-2 text-caption text-ink-secondary">이 날짜에 맞는 배출 규칙이 없어요. 확인 필요.</p>
      ) : (
        <>
          <p className="mt-1 font-num text-caption text-ink-secondary">{d.text}</p>
          <div className="mt-2.5">
            <ul className="flex flex-wrap gap-1.5" aria-label="오늘 낼 수 있는 품목">
              {w.homeAllowedChips.map((c) => (
                <li key={c}>
                  <Chip tone="ok">{c}</Chip>
                </li>
              ))}
            </ul>
          </div>
          {w.unverifiedChips.some((c) => w.homeAllowedChips.includes(c)) ? (
            <p className="mt-2 text-caption text-ink-secondary">{w.unverifiedChips.join("·")} 요일은 확인 필요(도청 요일표에 따로 없음)</p>
          ) : w.rule?.pet_note && w.homeAllowedChips.includes("페트병") ? (
            <p className="mt-2 text-caption text-ink-secondary">투명 페트병은 플라스틱과 같은 날, 전용 수거함에 따로 넣어요</p>
          ) : null}
          {d.overnight && prev.length > 0 && (
            <p className="mt-2 text-caption text-ink-secondary">
              {d.overnight.label}({prev.join("·")})은 오늘 오전 4시까지 낼 수 있어요
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function MarketCard({ now, place }: { now: Date; place: Place }) {
  const today = kst(now).ymd;
  // 고른 동네에서 가까운 순서로, 장마다 한 줄씩(카드 위 "N곳"과 줄 수가 같게).
  // 반경(NEARBY_KM) 안에 하나도 없으면 목록 대신 "가장 가까운 장(약 N km, 멀어요)" 문장으로 멀다는 걸 알린다
  const { all, near, nearest } = splitNearby(marketsOn(today), place);
  const list = near.length ? all : [];
  return (
    <Card className="px-2 pt-4 pb-2" aria-labelledby="market-title">
      <div className="flex items-center justify-between px-2">
        <h2 id="market-title" className="flex items-center gap-2 text-heading">
          <Store size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘 열리는 장
        </h2>
        <Chip tone={list.length ? "citrus" : "neutral"}>{list.length ? `${list.length}곳` : nearest ? "근처 없음" : "0곳"}</Chip>
      </div>
      {list.length === 0 && nearest ? (
        <div className="px-2 pt-2 pb-3">
          <p className="text-body text-ink-primary">
            {place.name} 가까운 곳({NEARBY_KM}km 안)엔 오늘 장이 없어요.
          </p>
          <Link href={`/market/${nearest.market.id}`} className="mt-1 inline-flex min-h-11 items-center text-caption font-medium text-sea">
            가장 가까운 장: {nearest.market.name}({kmLabel(nearest.km) || "거리 모름"}, 멀어요)
          </Link>
        </div>
      ) : list.length === 0 ? (
        <NoMarketToday today={today} />
      ) : (
        <ul className="mt-1">
          {list.map(({ market: m, uncertain, km }) => {
            const sub = `${daysLabel(m)} · ${m.area.replace(/^(제주시|서귀포시) /, "")}${km != null ? ` · ${kmLabel(km)}` : ""}`;
            const check = uncertain || !m.verified;
            return (
              <li key={m.id}>
                <RowLink href={`/market/${m.id}`} label={`${m.name}, ${sub}${check ? ", 확인 필요" : ""}`}>
                  <PlacePhoto name={m.name} size={48} icon={Store} />
                  <span className="min-w-0">
                    <span className="block truncate text-body font-medium">{m.name}</span>
                    <span className="block truncate text-caption text-ink-secondary">{sub}</span>
                  </span>
                  {check && <Chip tone="warn" className="ml-auto">확인 필요</Chip>}
                </RowLink>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function NoMarketToday({ today }: { today: string }) {
  const next = marketData.markets
    .map((m) => ({ m, d: upcomingDates(m, today, 1)[0] }))
    .sort((a, b) => (a.d < b.d ? -1 : 1))[0];
  return (
    <div className="px-2 pt-2 pb-3">
      <p className="text-body text-ink-primary">오늘은 열리는 오일장이 없어요.</p>
      {next && (
        <Link href="/market" className="mt-1 inline-flex min-h-11 items-center text-caption font-medium text-sea">
          다음 장: {formatMonthDay(next.d)}({dday(next.d, today).label}) {next.m.name} · 장터 달력 보기
        </Link>
      )}
    </div>
  );
}
