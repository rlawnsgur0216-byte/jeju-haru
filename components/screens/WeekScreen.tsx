"use client";
import { useState } from "react";
// 7일 날씨: 날씨와 바람 보드.
// 배출 요일·오일장·일출·물때 상세는 오늘 화면·장터 달력과 겹쳐서 여기서는 보여 주지 않는다(docs/DECISIONS.md).
import { CloudSun, Wind } from "lucide-react";
import { addDays, dayOfWeek, formatMonthDay, formatRange, kst, parseYmd, range, WEEKDAYS } from "@/lib/date";
import { COND_LABEL, WIND_STRONG, WIND_WARN, type DaySummary } from "@/lib/weather/types";
import { Card, DemoChip, ErrorState, Notice, PageHeader, PrevNext, Skeleton, Spinner } from "../ui";
import { WeatherIcon } from "../WeatherIcon";
import { usePlace } from "../PlaceProvider";
import { useNow, useWeather } from "../hooks";

export function WeekScreen() {
  const now = useNow();
  const { place, ready } = usePlace();
  const weather = useWeather(place.id, ready);
  const [offset, setOffset] = useState(0); // 주 단위 이동 (0 = 오늘부터 7일)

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
        <div className="grid grid-cols-[20px_repeat(7,minmax(0,1fr))]" role="list">
          <div className="flex flex-col items-center pt-[58px] text-ink-tertiary" aria-hidden>
            <span className="flex h-[76px] items-center"><CloudSun size={18} strokeWidth={1.75} /></span>
            <span className="flex h-8 items-center"><Wind size={18} strokeWidth={1.75} /></span>
          </div>
          {days.map((d) => (
            <DayColumn
              key={d}
              date={d}
              isToday={d === today}
              weather={weatherByDate.get(d)}
              loading={weather.status === "loading"}
            />
          ))}
        </div>
      </Card>
      {weather.status === "error" && (
        <Card className="mt-3">
          <ErrorState title="날씨를 불러오지 못했어요" body="잠시 뒤 다시 시도해 주세요." onRetry={weather.retry} />
        </Card>
      )}
      {weather.data && <p className="mt-2 text-caption text-ink-secondary">{weather.data.windNote}</p>}

    </main>
  );
}

function DayColumn({ date, isToday, weather, loading }: { date: string; isToday: boolean; weather?: DaySummary; loading: boolean }) {
  const dow = dayOfWeek(date);
  const dowColor = dow === 0 ? "text-risk" : dow === 6 ? "text-sea" : "text-ink-secondary";
  const label = `${formatMonthDay(date)} ${WEEKDAYS[dow]}요일${isToday ? " 오늘" : ""}, ${weather ? `${COND_LABEL[weather.cond]} 최고 ${weather.tmax ?? "정보 없음"}도` : "날씨 정보 없음"}${weather?.windMax != null ? `, 바람 최대 ${Math.round(weather.windMax)}미터` : ""}`;
  return (
    <div role="listitem" aria-label={label} className={`flex flex-col items-center rounded-r16 pt-2 pb-2 ${isToday ? "bg-sea-soft ring-2 ring-sea ring-inset" : ""}`}>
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
    </div>
  );
}

// 바람 색: 오늘 화면과 같은 기준(10m/s 이상 주황, 14m/s 이상 빨강)
function windTone(w: number | null | undefined) {
  if (w == null) return "text-ink-primary";
  if (w >= WIND_WARN) return "font-semibold text-risk";
  if (w >= WIND_STRONG) return "font-semibold text-citrus-ink";
  return "text-ink-primary";
}

