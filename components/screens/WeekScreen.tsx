"use client";
// 주간: 이번 주 정보만(오늘 하루 정보는 오늘 화면에). 순서: 7일 날씨·바람 → 다가오는 특보(있을 때만) → 이번 주 나들이
// → 이번 주 배출(요일표) → 이번 주 오일장 → 다가오는 제주 행사 → 이번 주 물때. (2026-12-17 사용자 요청·추천 순서)
import { useState } from "react";
import { fmtWind } from "@/lib/wind";
import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, Check, CloudSun, Mountain, Store, Trash2, Waves, Wind } from "lucide-react";
import { wasteForDate } from "@/lib/waste";
import { marketsOn, sortByDistance, kmLabel } from "@/lib/markets";
import { dayViews, type DayView } from "@/lib/weather/dayView";
import type { Place } from "@/lib/locations";
import { indoorTip, pickOuting } from "@/lib/outing";
import { tideTrend } from "@/lib/sea/trend";
import type { SeaPayload } from "@/lib/sea/types";
import { addDays, dayOfWeek, formatMonthDay, formatRange, kst, parseYmd, range, WEEKDAYS } from "@/lib/date";
import { COND_LABEL, WIND_STRONG, WIND_WARN, type DaySummary } from "@/lib/weather/types";
import { Card, Chip, DemoChip, ErrorState, LoadingBlock, Notice, PageHeader, PrevNext, RefreshButton, Spinner, VerifyChip } from "../ui";
import { WeatherIcon } from "../WeatherIcon";
import { EventsCard } from "../EventsCard";
import { usePlace } from "../PlaceProvider";
import { useNow, useSea, useWeather } from "../hooks";
import { SourceNote } from "../SourceNote";
import { CardFooter, MoreButton, useMore, useOpen } from "../MoreButton";

export function WeekScreen() {
  const now = useNow();
  const { place, ready } = usePlace();
  const weather = useWeather(place.id, ready);
  const sea = useSea(place.id, ready);
  const [offset, setOffset] = useState(0); // 주 단위 이동 (0 = 오늘부터 7일)

  if (!now) {
    return (
      <main id="main" className="px-5 pb-28">
        <PageHeader eyebrow=" " title="이번 주" />
        <LoadingBlock label="이번 주 날씨 불러오는 중…" className="h-[200px] rounded-r20" />
      </main>
    );
  }
  const today = kst(now).ymd;
  const start = addDays(today, offset * 7);
  const days = range(start, 7);
  // 홈·물어보기와 같은 "하루 보기"(오늘 칸 = 지금 하늘 + 지금부터 자정까지)
  const weatherByDate = new Map<string, DayView>((weather.data ? dayViews(weather.data, now) : []).map((d) => [d.date, d]));

  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <PageHeader
        eyebrow={formatRange(days[0], days[6])}
        title={offset === 0 ? "이번 주" : offset === 1 ? "다음 주" : "지난 주"}
        right={
          <span className="flex items-center gap-1">
            <RefreshButton
              label="이번 주 날씨"
              busy={weather.refreshing || sea.refreshing}
              onClick={() => {
                weather.retry();
                sea.retry();
              }}
            />
            <PrevNext
              prevLabel="이전 7일"
              nextLabel="다음 7일"
              onPrev={() => setOffset((o) => o - 1)}
              onNext={() => setOffset((o) => o + 1)}
              prevDisabled={offset <= -1}
              nextDisabled={offset >= 1}
            />
          </span>
        }
      />

      {weather.status === "loading" && <div className="mb-3"><Spinner label="날씨 불러오는 중…" /></div>}
      {weather.status === "stale" && <div className="mb-3"><Notice>{weather.error}</Notice></div>}
      {weather.data?.mode === "demo" && (
        <p className="mb-2 flex items-center gap-2 text-caption text-ink-secondary">
          <DemoChip label="데모 날씨" /> 기상청 키 연결 전이라 날씨는 실제가 아니에요.
        </p>
      )}

      <Card className="px-0.5 py-2" aria-label="7일 날씨와 바람">
        <div className="grid grid-cols-[20px_repeat(7,minmax(0,1fr))]" role="list">
          <div className="flex flex-col items-center pt-[58px] text-ink-tertiary" aria-hidden>
            <span className="flex h-[76px] items-center"><CloudSun size={18} strokeWidth={1.75} /></span>
            <span className="flex h-8 items-center"><Wind size={18} strokeWidth={1.75} /></span>
          </div>
          {days.map((d) => (
            <DayColumn key={d} date={d} isToday={d === today} weather={weatherByDate.get(d)} loading={weather.status === "loading"} />
          ))}
        </div>
      </Card>
      {weather.status === "error" && (
        <Card className="mt-3">
          <ErrorState title="날씨를 불러오지 못했어요" body="잠시 뒤 다시 시도해 주세요." onRetry={weather.retry} />
        </Card>
      )}
      {weather.data && <p className="mt-2 text-caption text-ink-secondary">바람의 단위는 초속(m/s)이에요.</p>}

      {offset === 0 && <PrelimCard sea={sea.data} />}
      {/* 순서(2026-12-18 사용자 결정): 날씨 → 배출(작게) → 행사 → 장 → 나들이 → 물때 */}
      <WeekWasteCard days={days} today={today} />
      {offset === 0 && <EventsCard variant="week" today={today} enabled={ready} className="mt-3" />}
      <WeekMarketCard days={days} today={today} place={place} />
      <OutingCard
        loading={weather.status === "loading"}
        failed={weather.status === "error"}
        demo={weather.data?.mode === "demo"}
        days={days.map((d) => weatherByDate.get(d)).filter((d): d is DayView => !!d)}
        today={today}
      />
      {offset === 0 && <TideTrendCard sea={sea.data} loading={sea.status === "loading"} />}
    </main>
  );
}

function DayColumn({ date, isToday, weather, loading }: { date: string; isToday: boolean; weather?: DaySummary; loading: boolean }) {
  const dow = dayOfWeek(date);
  const dowColor = dow === 0 ? "text-risk" : dow === 6 ? "text-sea" : "text-ink-secondary";
  const label = `${formatMonthDay(date)} ${WEEKDAYS[dow]}요일${isToday ? " 오늘" : ""}, ${weather && weather.source !== "none" ? `${COND_LABEL[weather.cond]} 최고 ${weather.tmax ?? "정보 없음"}도 최저 ${weather.tmin ?? "정보 없음"}도` : "날씨 정보 없음"}${weather?.windMax != null ? `, 바람 최대 초속 ${fmtWind(weather.windMax)}미터` : ""}`;
  return (
    <div role="listitem" className={`flex flex-col items-center rounded-r16 pt-2 pb-2 ${isToday ? "bg-sea-soft" : ""}`}>
      <span className="sr-only">{label}</span>
      <span aria-hidden className="flex flex-col items-center">
        <span className={`text-label ${dowColor}`}>{WEEKDAYS[dow]}</span>
        <span className="font-num text-num-m">{parseYmd(date).day}</span>
        <span className="mt-2 flex h-[76px] flex-col items-center gap-0.5">
          {loading ? (
            <span className="skeleton mt-1 h-14 w-7 rounded-r8" />
          ) : weather && weather.source !== "none" ? (
            <>
              <WeatherIcon cond={weather.cond} size={22} decorative />
              <span className="font-num text-num-s">{weather.tmax ?? "–"}°</span>
              <span className="font-num text-caption text-ink-secondary">{weather.tmin ?? "–"}°</span>
            </>
          ) : (
            <span className="pt-4 text-caption text-ink-secondary">–</span>
          )}
        </span>
        <span className={`flex h-8 items-center font-num text-num-s ${windTone(weather?.windMax)}`}>
          {weather?.windMax != null ? fmtWind(weather.windMax) : <span className="text-ink-secondary">–</span>}
        </span>
      </span>
    </div>
  );
}

/** 이번 주 배출: 요일마다 다른 품목은 표로, 매일 되는 품목은 한 줄로(제주시 요일별 배출제) */
function WeekWasteCard({ days, today }: { days: string[]; today: string }) {
  const byDay = days.map((d) => ({ date: d, w: wasteForDate(d) }));
  const chipOrder: string[] = [];
  for (const { w } of byDay) for (const c of [...w.allowedChips, ...w.notAllowedChips]) if (!chipOrder.includes(c)) chipOrder.push(c);
  const everyDay = chipOrder.filter((c) => byDay.every(({ w }) => w.allowedChips.includes(c)));
  const rows = chipOrder.filter((c) => !everyDay.includes(c));
  const noRule = byDay.some(({ w }) => !w.rule);
  const unverified = byDay.some(({ w }) => w.rule && !w.rule.verified);
  return (
    <Card className="mt-3 px-4 py-3" aria-labelledby="week-waste-title">
      <SectionTitle id="week-waste-title" icon={Trash2} right={unverified ? <VerifyChip verified={false} /> : undefined}>
        이번 주 배출
      </SectionTitle>
      {rows.length > 0 && (
        <table className="mt-2 w-full table-fixed border-collapse text-center">
          <caption className="sr-only">품목별로 이번 주에 낼 수 있는 요일(제주시 기준)</caption>
          <thead>
            <tr>
              <th scope="col" className="w-[64px] pb-1 text-left text-label font-normal text-ink-secondary">
                품목
              </th>
              {days.map((d) => {
                const dow = dayOfWeek(d);
                return (
                  <th key={d} scope="col" className={`pb-1 text-label font-medium ${d === today ? "rounded-t-r8 bg-sea-soft text-sea" : dow === 0 ? "text-risk" : dow === 6 ? "text-sea" : "text-ink-secondary"}`}>
                    {WEEKDAYS[dow]}
                    <span className="sr-only"> {formatMonthDay(d)}{d === today ? " 오늘" : ""}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c} className="border-t border-line">
                <th scope="row" className="py-1 text-left text-label font-medium text-ink-primary">
                  {c}
                </th>
                {byDay.map(({ date, w }) => {
                  const ok = w.allowedChips.includes(c);
                  return (
                    <td key={date} className={`py-1 ${date === today ? "bg-sea-soft" : ""}`}>
                      {!w.rule ? (
                        <span className="text-caption text-ink-tertiary">?<span className="sr-only">확인 필요</span></span>
                      ) : ok ? (
                        <Check size={15} strokeWidth={2.25} className="mx-auto text-ok" aria-label="낼 수 있어요" />
                      ) : (
                        <span className="text-caption text-ink-tertiary" aria-label="안 돼요">·</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {everyDay.length > 0 && <p className="mt-1.5 text-caption text-ink-secondary">매일 낼 수 있어요: {everyDay.join(" · ")}</p>}
      <p className="mt-1 text-caption text-ink-secondary">
        제주시 요일별 배출제 기준 · 클린하우스는 오후 3시~다음 날 오전 4시{noRule ? " · 규칙이 없는 날은 확인 필요" : ""}
      </p>
    </Card>
  );
}

/** 이번 주 오일장: 날마다 열리는 장(고른 동네에서 가까운 순) */
function WeekMarketCard({ days, today, place }: { days: string[]; today: string; place: Place }) {
  // 기본은 날마다 한 줄 요약(간략히), 버튼으로 시장별 줄·거리·상세 링크
  const more = useOpen();
  const byDay = days.map((d) => ({ d, list: sortByDistance(marketsOn(d), place) }));
  return (
    <Card className="mt-3 px-4 py-4" aria-labelledby="week-market-title">
      <SectionTitle id="week-market-title" icon={Store} right={<Link href="/market" className="-my-2 inline-flex min-h-11 items-center text-caption font-medium text-sea">장터 달력</Link>}>
        이번 주 오일장
      </SectionTitle>
      {!more.open ? (
        <ul className="mt-2 space-y-1">
          {byDay.map(({ d, list }) => (
            <li key={d} className="flex items-baseline gap-3">
              <span className={`w-[112px] shrink-0 whitespace-nowrap text-caption font-semibold ${d === today ? "text-sea" : "text-ink-primary"}`}>
                {dayName(d)}
                {d === today ? " 오늘" : ""}
              </span>
              <span className={`min-w-0 flex-1 truncate text-caption ${list.length ? "text-ink-primary" : "text-ink-secondary"}`}>
                {list.length ? list.map(({ market: m }) => shortMarket(m.name)).join(" · ") : "없음"}
                {list.some(({ market: m, uncertain }) => uncertain || !m.verified) ? " (확인 필요 포함)" : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
      <ul className="mt-2 divide-y divide-line">
        {byDay.map(({ d, list }) => {
          return (
            <li key={d} className="flex items-start gap-3 py-1">
              <span className={`w-[76px] shrink-0 pt-3 text-caption font-semibold ${d === today ? "text-sea" : "text-ink-primary"}`}>
                {dayName(d)}
                {d === today ? " 오늘" : ""}
              </span>
              {list.length === 0 ? (
                <span className="flex min-h-11 items-center text-caption text-ink-secondary">열리는 장 없음</span>
              ) : (
                <span className="flex min-w-0 flex-1 flex-col">
                  {list.map(({ market: m, uncertain, km }) => (
                    <Link key={m.id} href={`/market/${m.id}`} className="flex min-h-11 items-center gap-2 text-body">
                      <span className="min-w-0 flex-1 truncate">{m.name}</span>
                      {km != null && <span className="shrink-0 text-caption text-ink-secondary">{kmLabel(km)}</span>}
                      {(uncertain || !m.verified) && <Chip tone="warn">확인 필요</Chip>}
                    </Link>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      )}
      <MoreButton open={more.open} hidden={1} onToggle={more.toggle} label="거리·상세 보기" />
    </Card>
  );
}

// 바람 색: 오늘 화면과 같은 기준(10m/s 이상 주황, 14m/s 이상 빨강)
function windTone(w: number | null | undefined) {
  if (w == null) return "text-ink-primary";
  if (w >= WIND_WARN) return "font-semibold text-risk";
  if (w >= WIND_STRONG) return "font-semibold text-citrus-ink";
  return "text-ink-primary";
}


/** 요약 줄에서 시장 이름 줄이기: "한림민속오일시장" → "한림" */
const shortMarket = (name: string) => name.replace(/(민속|향토)?오일시장$/, "").replace(/시장$/, "") || name;

const dayName = (d: string) => `${formatMonthDay(d)}(${WEEKDAYS[dayOfWeek(d)]})`;

/** 날짜(왼쪽 고정 폭) | 짧은 설명 */
function DayLine({ date, detail, tip }: { date: string; detail: string; tip?: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-[96px] shrink-0 text-body font-semibold">{dayName(date)}</span>
      <span className="min-w-0">
        <span className="block font-num text-caption text-ink-secondary">{detail}</span>
        {tip && <span className="block text-caption text-sea">→ {tip}</span>}
      </span>
    </div>
  );
}

function SectionTitle({ id, icon: I, children, right }: { id: string; icon: typeof Mountain; children: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h2 id={id} className="flex items-center gap-2 text-heading">
        <I size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> {children}
      </h2>
      {right}
    </div>
  );
}

/** 이번 주 나들이 좋은 날: 하늘·강수확률·바람으로 비교 */
function OutingCard({ loading, failed, demo, days, today }: { loading: boolean; failed: boolean; demo: boolean; days: DaySummary[]; today: string }) {
  if (failed) return null;
  if (loading) return <LoadingBlock label="나들이 좋은 날 계산 중…" className="mt-3 h-[132px] rounded-r20" />;
  const { best, indoor, rated } = pickOuting(days, today);
  const noWind = [best, ...indoor].some((d) => d?.noWind);
  const note = (
    <SourceNote className="mt-2">
      기상청 예보로 계산한 참고예요{noWind ? ". 바람 예보가 없는 날(5일째부터)은 하늘·비만 봐요" : ""}.
    </SourceNote>
  );
  return (
    <Card className="mt-3 px-5 py-4" aria-labelledby="outing-title">
      <SectionTitle id="outing-title" icon={Mountain} right={demo ? <DemoChip /> : undefined}>
        이번 주 나들이
      </SectionTitle>
      {rated === 0 ? (
        <p className="mt-2 text-body text-ink-secondary">이 기간은 예보가 없어요.</p>
      ) : (
        <>
          <div className="mt-3">
            <p className="text-label text-ink-secondary">가장 좋은 날</p>
            {best ? (
              <DayLine date={best.date} detail={best.reasons.join(" · ")} />
            ) : (
              <p className="mt-0.5 text-body">이번 주는 비나 바람이 있는 날이 많아요. 아래 날처럼 실내 일정을 추천해요.</p>
            )}
          </div>
          {indoor.length > 0 && (
            <div className="mt-3">
              <p className="text-label text-ink-secondary">실내 추천 날</p>
              <IndoorDays indoor={indoor} note={note} />
            </div>
          )}
          {indoor.length === 0 && note}
        </>
      )}
    </Card>
  );
}

/** 실내 추천 날: 기본 2일만, 버튼으로 전부 */
function IndoorDays({ indoor, note }: { indoor: ReturnType<typeof pickOuting>["indoor"]; note: ReactNode }) {
  const more = useMore(indoor, 2);
  return (
    <>
      <ul className="mt-0.5 space-y-1.5">
        {more.shown.map((a) => (
          <li key={a.date}>
            <DayLine date={a.date} detail={a.reasons.join(" · ")} tip={indoorTip(a.indoorWhy)} />
          </li>
        ))}
      </ul>
      <CardFooter className="mt-1">
        <MoreButton open={more.open} hidden={more.hidden} onToggle={more.toggle} unit="일" />
        {note}
      </CardFooter>
    </>
  );
}

/** 다가오는 특보: 기상청 예비특보 중 제주 지역. 없으면 숨김 */
function PrelimCard({ sea }: { sea: SeaPayload | null }) {
  const w = sea?.warnings;
  const lines = w?.data?.preliminary ?? [];
  // 기본은 줄마다 한 줄로 줄여서(간략히), 버튼으로 전체 문장
  const more = useOpen();
  const long = lines.length > 2 || lines.some((l) => l.length > 30);
  if (!w || lines.length === 0) return null;
  return (
    <Card className="mt-3 px-5 py-4" aria-labelledby="prelim-title">
      <SectionTitle id="prelim-title" icon={AlertTriangle} right={w.status === "demo" ? <DemoChip label="데모 특보" /> : undefined}>
        다가오는 특보
      </SectionTitle>
      <ul className="mt-2 space-y-1.5">
        {(more.open ? lines : lines.slice(0, 2)).map((l) => {
          const cut = l.indexOf(" · ");
          const kind = cut > 0 ? l.slice(0, cut) : "";
          const rest = cut > 0 ? l.slice(cut + 3) : l;
          return (
            <li key={l} className={`text-body ${more.open ? "" : "truncate"}`}>
              {kind && <span className="font-semibold text-risk">{kind} </span>}
              <span>{rest}</span>
            </li>
          );
        })}
      </ul>
      <CardFooter>
        <MoreButton open={more.open} hidden={long ? 1 : 0} onToggle={more.toggle} label={lines.length > 2 ? `${lines.length - 2}개 더 · 자세히 보기` : "자세히 보기"} />
        <SourceNote>
          기상청 예비특보{w.data?.issuedAt ? ` · ${w.data.issuedAt} 발표` : ""}. 실제 특보는 바뀌거나 발표되지 않을 수 있어요.
        </SourceNote>
      </CardFooter>
    </Card>
  );
}

/** 이번 주 물때 흐름: 물높이 차(만조-간조)가 가장 큰 날·작은 날 */
function TideTrendCard({ sea, loading }: { sea: SeaPayload | null; loading: boolean }) {
  if (loading) return <LoadingBlock label="이번 주 물때 불러오는 중…" className="mt-3 h-[120px] rounded-r20" />;
  const tide = sea?.tide;
  const t = tide?.data ? tideTrend(tide.data.days) : null;
  if (!tide || !t) return null;
  return (
    <Card className="mt-3 px-5 py-4" aria-labelledby="tide-title">
      <SectionTitle id="tide-title" icon={Waves} right={tide.status === "demo" ? <DemoChip /> : undefined}>
        이번 주 물때
      </SectionTitle>
      <dl className="mt-3 space-y-2">
        <div>
          <dt className="text-label text-ink-secondary">물이 가장 많이 빠지는 날</dt>
          <dd>
            <DayLine date={t.most.date} detail={`간조 ${t.most.lows.join("·")} · 물높이 차 ${t.most.range}cm`} />
          </dd>
        </div>
        <div>
          <dt className="text-label text-ink-secondary">물이 가장 적게 빠지는 날</dt>
          <dd>
            <DayLine date={t.least.date} detail={`간조 ${t.least.lows.join("·")} · 물높이 차 ${t.least.range}cm`} />
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-caption text-ink-secondary">
        {tide.data?.station} 기준 예측이에요. 갯바위·바다에 들어갈 땐 물이 다시 차는 시간과 특보를 꼭 확인하세요.
      </p>
    </Card>
  );
}
