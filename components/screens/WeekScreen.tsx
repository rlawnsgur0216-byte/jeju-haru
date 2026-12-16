"use client";
import { useState } from "react";
import { CloudSun, Store, Trash2, Wind } from "lucide-react";
import { addDays, dayOfWeek, formatMonthDay, formatRange, kst, parseYmd, range, WEEKDAYS } from "@/lib/date";
import { wasteForDate, type Region } from "@/lib/waste";
import { marketsOn, daysLabel } from "@/lib/markets";
import { COND_LABEL, WIND_STRONG, WIND_WARN, type DaySummary } from "@/lib/weather/types";
import { Card, Chip, DemoChip, ErrorState, IconTile, Notice, PageHeader, PrevNext, Skeleton, Spinner } from "../ui";
import { WeatherIcon } from "../WeatherIcon";
import { usePlace } from "../PlaceProvider";
import { useNow, useWeather } from "../hooks";

const BADGE_STYLE: Record<string, string> = {
  플: "bg-sea-soft text-sea",
  종: "bg-warn-soft text-warn",
  비: "bg-citrus-soft text-citrus-ink",
  불: "bg-bg-sunken text-ink-secondary",
};

export function WeekScreen() {
  const now = useNow();
  const { place, ready } = usePlace();
  const weather = useWeather(place.id, ready);
  const [offset, setOffset] = useState(0); // 주 단위 이동 (0 = 오늘부터 7일)
  const [picked, setPicked] = useState<string | null>(null);

  if (!now) {
    return (
      <main id="main" className="px-5 pb-28">
        <PageHeader eyebrow=" " title="이번 주" />
        <Skeleton className="h-[330px] rounded-r20" />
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
            <span className="flex h-[64px] items-center"><Trash2 size={18} strokeWidth={1.75} /></span>
            <span className="flex h-9 items-center"><Store size={18} strokeWidth={1.75} /></span>
          </div>
          {days.map((d) => (
            <DayColumn
              key={d}
              date={d}
              region={place.city as Region}
              isToday={d === today}
              selected={d === selected}
              weather={weatherByDate.get(d)}
              loading={weather.status === "loading"}
              onSelect={() => setPicked(d)}
            />
          ))}
        </div>
        <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-line px-2 pt-2.5 pb-1.5 text-label text-ink-secondary" aria-label="배출 글자 설명">
          {[
            ["플", "플라스틱"],
            ["종", "종이"],
            ["비", "비닐"],
            ["불", "불연성"],
          ].map(([b, l]) => (
            <li key={b} className="flex items-center gap-1">
              <span className={`flex h-5 w-5 items-center justify-center rounded-r6 ${BADGE_STYLE[b]}`}>{b}</span>
              {l}
            </li>
          ))}
        </ul>
      </Card>
      {weather.status === "error" && (
        <Card className="mt-3">
          <ErrorState title="날씨를 불러오지 못했어요" body="배출과 장터는 그대로 볼 수 있어요." onRetry={weather.retry} />
        </Card>
      )}
      {weather.data && <p className="mt-2 text-caption text-ink-secondary">{weather.data.windNote}</p>}

      <DayDetail date={selected} today={today} weather={weatherByDate.get(selected)} region={place.city as Region} weatherFailed={weather.status === "error"} />
    </main>
  );
}

function DayColumn({ date, isToday, selected, weather, loading, onSelect, region }: { date: string; isToday: boolean; selected: boolean; weather?: DaySummary; loading: boolean; onSelect: () => void; region: Region }) {
  const dow = dayOfWeek(date);
  const waste = wasteForDate(date, region);
  const markets = marketsOn(date);
  const dowColor = dow === 0 ? "text-risk" : dow === 6 ? "text-sea" : "text-ink-secondary";
  const label = `${formatMonthDay(date)} ${WEEKDAYS[dow]}요일${isToday ? " 오늘" : ""}, ${weather ? `${COND_LABEL[weather.cond]} 최고 ${weather.tmax ?? "정보 없음"}도` : "날씨 정보 없음"}, 배출 ${waste.badges.join(" ") || "매일 품목만"}, 장 ${markets.length}곳`;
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
      <span className="flex h-[64px] flex-col items-center justify-start gap-1 pt-1">
        {waste.badges.map((b) => (
          <span key={b} className={`flex h-[22px] w-[22px] items-center justify-center rounded-r8 text-label ${BADGE_STYLE[b]}`}>
            {b}
          </span>
        ))}
      </span>
      <span className="flex h-9 items-center">
        {markets.length > 0 ? (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-citrus-soft font-num text-label text-citrus-ink">{markets.length}</span>
        ) : (
          <span className="text-caption text-ink-secondary">–</span>
        )}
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

function DayDetail({ date, today, weather, region, weatherFailed }: { date: string; today: string; weather?: DaySummary; region: Region; weatherFailed?: boolean }) {
  const dow = dayOfWeek(date);
  const waste = wasteForDate(date, region);
  const markets = marketsOn(date);
  // 일주일 내내 되는 품목(매일)과 요일마다 바뀌는 품목을 나눠 보여 준다.
  const weekAllowed = range(addDays(date, -dow), 7).map((d) => wasteForDate(d, region).allowedChips);
  const daily = waste.allowedChips.filter((c) => weekAllowed.every((a) => a.includes(c)));
  const varying = waste.allowedChips.filter((c) => !daily.includes(c));
  const notToday = waste.notAllowedChips;
  const marketVerified = markets.every((o) => o.market.verified && !o.uncertain);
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
          </div>
          {weather?.windMax != null && weather.windMax >= WIND_WARN ? <Chip tone="risk">강풍 주의</Chip> : weather?.windMax != null && weather.windMax >= WIND_STRONG ? <Chip tone="citrus">바람 강함</Chip> : null}
        </div>
        <div className="flex items-center gap-3 py-3.5">
          <IconTile icon={Trash2} size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium">{varying.length ? `${varying.join("·")} 내는 날` : "매일 품목만 내는 날"}</p>
            <p className="text-caption text-ink-secondary">{notToday.length ? `${notToday.join("·")}은 안 돼요` : "모든 품목 가능"}</p>
            {daily.length > 0 && <p className="text-caption text-ink-secondary">매일: {daily.join("·")}</p>}
          </div>
          {waste.rule && !waste.rule.verified && <Chip tone="warn">확인 필요</Chip>}
        </div>
        <div className="flex items-center gap-3 py-3.5">
          <IconTile icon={Store} size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium">{markets.length === 1 ? markets[0].market.name : markets.length ? `${markets.map((o) => o.market.filter_label).join(" · ")} 오일시장` : "열리는 오일장이 없어요"}</p>
            <p className="text-caption text-ink-secondary">{markets.length ? [...new Set(markets.map((o) => daysLabel(o.market)))].join(", ") : "장터 달력에서 다른 날을 볼 수 있어요"}</p>
          </div>
          {markets.length > 0 && !marketVerified && <Chip tone="warn">확인 필요</Chip>}
        </div>
      </Card>
    </section>
  );
}
