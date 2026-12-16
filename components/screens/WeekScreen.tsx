"use client";
import { useState } from "react";
// 7일 날씨·바다: 날씨와 바람, 날짜별 일출·일몰과 물때.
// 배출 요일과 오일장은 오늘 화면·장터 달력과 겹쳐서 여기서는 보여 주지 않는다(docs/DECISIONS.md).
import { CloudSun, Wind } from "lucide-react";
import { addDays, dayOfWeek, formatMonthDay, formatRange, kst, parseYmd, range, WEEKDAYS } from "@/lib/date";
import { windFeel } from "@/lib/wind";
import { COND_LABEL, WIND_STRONG, WIND_WARN, type DaySummary } from "@/lib/weather/types";
import type { SeaPayload } from "@/lib/sea/types";
import { Card, Chip, DemoChip, ErrorState, IconTile, Notice, PageHeader, PrevNext, Skeleton, Spinner } from "../ui";
import { WeatherIcon } from "../WeatherIcon";
import { usePlace } from "../PlaceProvider";
import { useNow, useSea, useWeather } from "../hooks";
import { SunRow, TideRow } from "../sea";

export function WeekScreen() {
  const now = useNow();
  const { place, ready } = usePlace();
  const weather = useWeather(place.id, ready);
  const sea = useSea(place.id, ready);
  const [offset, setOffset] = useState(0); // 주 단위 이동 (0 = 오늘부터 7일)
  const [picked, setPicked] = useState<string | null>(null);

  if (!now) {
    return (
      <main id="main" className="px-5 pb-28">
        <PageHeader eyebrow=" " title="이번 주" />
        <Skeleton className="h-[200px] rounded-r20" />
      </main>
    );
  }
  const today = kst(now).ymd;
  const start = addDays(today, offset * 7);
  const days = range(start, 7);
  const selected = picked && days.includes(picked) ? picked : days[0];
  const weatherByDate = new Map<string, DaySummary>((weather.data?.daily ?? []).map((d) => [d.date, d]));

  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <PageHeader
        eyebrow={formatRange(days[0], days[6])}
        title={offset === 0 ? "이번 주" : offset === 1 ? "다음 주" : "지난 주"}
        right={
          <PrevNext
            prevLabel="이전 7일"
            nextLabel="다음 7일"
            onPrev={() => setOffset((o) => o - 1)}
            onNext={() => setOffset((o) => o + 1)}
            prevDisabled={offset <= -1}
            nextDisabled={offset >= 1}
          />
        }
      />

      {weather.status === "loading" && <div className="mb-3"><Spinner label="날씨 불러오는 중…" /></div>}
      {weather.status === "stale" && <div className="mb-3"><Notice>{weather.error}</Notice></div>}
      {weather.data?.mode === "demo" && (
        <p className="mb-2 flex items-center gap-2 text-caption text-ink-secondary">
          <DemoChip label="데모 날씨" /> 기상청 키 연결 전이라 날씨는 실제가 아니에요.
        </p>
      )}

      <Card className="px-0.5 py-2" aria-label="7일 보드">
        <div className="grid grid-cols-[20px_repeat(7,minmax(0,1fr))]" role="group">
          <div className="flex flex-col items-center pt-[58px] text-ink-tertiary" aria-hidden>
            <span className="flex h-[76px] items-center"><CloudSun size={18} strokeWidth={1.75} /></span>
            <span className="flex h-8 items-center"><Wind size={18} strokeWidth={1.75} /></span>
          </div>
          {days.map((d) => (
            <DayColumn
              key={d}
              date={d}
              isToday={d === today}
              selected={d === selected}
              weather={weatherByDate.get(d)}
              loading={weather.status === "loading"}
              onSelect={() => setPicked(d)}
            />
          ))}
        </div>
      </Card>
      {weather.status === "error" && (
        <Card className="mt-3">
          <ErrorState title="날씨를 불러오지 못했어요" body="일출·일몰과 물때는 아래에서 볼 수 있어요." onRetry={weather.retry} />
        </Card>
      )}
      {weather.data && <p className="mt-2 text-caption text-ink-secondary">{weather.data.windNote}</p>}

      {sea.status === "stale" && <div className="mt-3"><Notice>{sea.error}</Notice></div>}
      <DayDetail date={selected} today={today} weather={weatherByDate.get(selected)} weatherFailed={weather.status === "error"} sea={sea.data} seaLoading={sea.status === "loading"} />
    </main>
  );
}

function DayColumn({ date, isToday, selected, weather, loading, onSelect }: { date: string; isToday: boolean; selected: boolean; weather?: DaySummary; loading: boolean; onSelect: () => void }) {
  const dow = dayOfWeek(date);
  const dowColor = dow === 0 ? "text-risk" : dow === 6 ? "text-sea" : "text-ink-secondary";
  const label = `${formatMonthDay(date)} ${WEEKDAYS[dow]}요일${isToday ? " 오늘" : ""}, ${weather ? `${COND_LABEL[weather.cond]} 최고 ${weather.tmax ?? "정보 없음"}도` : "날씨 정보 없음"}${weather?.windMax != null ? `, 바람 최대 ${Math.round(weather.windMax)}미터` : ""}`;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={label}
      className={`flex flex-col items-center rounded-r16 pt-2 pb-2 transition-colors ${isToday ? "bg-sea-soft" : selected ? "bg-bg-sunken" : "hover:bg-bg-base"} ${selected ? "ring-2 ring-sea ring-inset" : ""}`}
    >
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
        {weather?.windMax != null ? Math.round(weather.windMax) : <span className="text-ink-secondary">–</span>}
      </span>
    </button>
  );
}

// 바람 색: 오늘 화면과 같은 기준(10m/s 이상 주황, 14m/s 이상 빨강)
function windTone(w: number | null | undefined) {
  if (w == null) return "text-ink-primary";
  if (w >= WIND_WARN) return "font-semibold text-risk";
  if (w >= WIND_STRONG) return "font-semibold text-citrus-ink";
  return "text-ink-primary";
}

function DayDetail({ date, today, weather, weatherFailed, sea, seaLoading }: { date: string; today: string; weather?: DaySummary; weatherFailed?: boolean; sea: SeaPayload | null; seaLoading: boolean }) {
  const dow = dayOfWeek(date);
  const feel = windFeel(weather?.windMax);
  const sun = sea?.sun.data?.find((d) => d.date === date);
  const tide = sea?.tide.data?.days.find((d) => d.date === date);
  return (
    <section className="mt-6" aria-labelledby="detail-title" aria-live="polite">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="detail-title" className="text-heading">
          {WEEKDAYS[dow]}요일{date === today ? " · 오늘" : ""}
        </h2>
        <Chip tone="sea">{formatMonthDay(date)}</Chip>
      </div>
      <Card className="divide-y divide-line px-4">
        <div className="flex items-center gap-3 py-3.5">
          <IconTile icon={CloudSun} size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium">
              {weather && weather.source !== "none" ? `${COND_LABEL[weather.cond]} · ${weather.tmax ?? "–"}° / ${weather.tmin ?? "–"}°` : "날씨 정보 없음"}
            </p>
            <p className="text-caption text-ink-secondary">
              {weather?.windMax != null ? `바람 최대 ${Math.round(weather.windMax)}m/s` : weatherFailed ? "날씨를 불러오지 못했어요" : weather?.source === "mid" ? "중기예보는 풍속이 없어요" : "예보 범위 밖이에요"}
              {weather?.pop != null ? ` · 강수확률 ${weather.pop}%` : ""}
            </p>
            {feel && <p className="text-caption text-ink-primary">{feel.feel}</p>}
            {feel?.impact && <p className="mt-0.5 text-caption font-medium text-risk">{feel.impact}</p>}
          </div>
          {weather?.windMax != null && weather.windMax >= WIND_WARN ? <Chip tone="risk">강풍 주의</Chip> : weather?.windMax != null && weather.windMax >= WIND_STRONG ? <Chip tone="citrus">바람 강함</Chip> : null}
        </div>
        {seaLoading ? (
          <div className="space-y-2 py-3.5" aria-busy="true">
            <div className="skeleton h-10 rounded-r12" />
            <div className="skeleton h-10 rounded-r12" />
          </div>
        ) : (
          <>
            <SunRow day={sun} part={sea?.sun} />
            <TideRow day={tide} part={sea?.tide} />
          </>
        )}
      </Card>
      {sea && <p className="mt-2 text-caption text-ink-secondary">{sea.basisNote} 물때는 날짜마다 약 50분씩 늦어져요.</p>}
    </section>
  );
}
