"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Store } from "lucide-react";
import { dayOfWeek, kst, monthGrid, parseYmd, shiftMonth, WEEKDAYS, toValidYmd } from "@/lib/date";
import { marketData, marketsOn, daysLabel, monthMarkets, sortByDistance, kmLabel, dday } from "@/lib/markets";
import { usePlace } from "../PlaceProvider";
import { MarketEventsSwitch } from "../MarketEventsSwitch";
import { Card, Chip, EmptyState, IconTile, LoadingBlock, Notice, PageHeader, PrevNext, RowLink } from "../ui";
import { PlacePhoto } from "../PlacePhoto";
import { HeartButton } from "../Interests";
import { useNow } from "../hooks";

export function MarketScreen() {
  const now = useNow();
  const { place } = usePlace();
  const params = useSearchParams();
  const initial = params.get("d");
  const [ym, setYm] = useState<{ year: number; month: number } | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(toValidYmd(initial));

  if (!now) {
    return (
      <main id="main" className="px-5 pb-28">
        <PageHeader eyebrow=" " title="장터" />
        <MarketEventsSwitch current="market" />
        <LoadingBlock label="장터 달력 불러오는 중…" className="h-[420px] rounded-r20" />
      </main>
    );
  }
  const today = kst(now).ymd;
  const base = ym ?? (picked ? { year: parseYmd(picked).year, month: parseYmd(picked).month } : { year: parseYmd(today).year, month: parseYmd(today).month });
  const weeks = monthGrid(base.year, base.month);
  const counts = monthMarkets(base.year, base.month, undefined, filter ?? undefined);
  const selected = picked && parseYmd(picked).month === base.month ? picked : parseYmd(today).month === base.month && parseYmd(today).year === base.year ? today : weeks[0].find((d) => d.inMonth)!.ymd;
  // 고른 동네에서 가까운 순서(동네 대표 지점끼리 직선거리)
  const list = sortByDistance(marketsOn(selected, undefined, filter ?? undefined), place);
  const move = (delta: number) => {
    setYm(shiftMonth(base.year, base.month, delta));
    setPicked(null);
  };

  return (
    <main id="main" className="pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <div className="px-5">
        <PageHeader eyebrow={`${base.year}년`} title={`${base.month}월 장터`} right={<PrevNext prevLabel="이전 달" nextLabel="다음 달" onPrev={() => move(-1)} onNext={() => move(1)} />} />
      </div>
      <div className="px-5 pb-3">
        <MarketEventsSwitch current="market" />
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-5 pb-3" role="radiogroup" aria-label="시장 고르기">
        {[{ id: null as string | null, label: "전체" }, ...marketData.markets.map((m) => ({ id: m.id as string | null, label: m.filter_label }))].map((f) => {
          const on = filter === f.id;
          return (
            <button
              key={f.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setFilter(f.id)}
              className={`h-11 shrink-0 rounded-full px-4 text-body font-medium ${on ? "bg-deep text-on-deep" : "border border-line bg-bg-raised text-ink-primary"}`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="px-5">
        <Card className="px-2 pt-3 pb-3">
          <table className="w-full table-fixed border-separate border-spacing-y-0.5" aria-label={`${base.year}년 ${base.month}월 장터 달력`}>
            <thead>
              <tr>
                {WEEKDAYS.map((w, i) => (
                  <th key={w} scope="col" className={`pb-2 text-label ${i === 0 ? "text-risk" : i === 6 ? "text-sea" : "text-ink-secondary"}`}>
                    {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week[0].ymd}>
                  {week.map(({ ymd, inMonth }) => {
                    const dow = dayOfWeek(ymd);
                    const n = inMonth ? (counts[ymd]?.length ?? 0) : 0;
                    const isToday = ymd === today;
                    const isSel = ymd === selected && inMonth;
                    const color = !inMonth ? "text-ink-tertiary" : dow === 0 ? "text-risk" : dow === 6 ? "text-sea" : "text-ink-primary";
                    return (
                      <td key={ymd} className="p-0 text-center">
                        <button
                          type="button"
                          disabled={!inMonth}
                          onClick={() => setPicked(ymd)}
                          aria-pressed={isSel}
                          aria-label={`${parseYmd(ymd).month}월 ${parseYmd(ymd).day}일, 장 ${n}곳${isToday ? ", 오늘" : ""}`}
                          className={`mx-auto flex h-12 w-full max-w-11 flex-col items-center justify-start rounded-r12 pt-1 ${isSel && !isToday ? "bg-sea-soft" : ""} ${inMonth ? "hover:bg-bg-base" : ""}`}
                        >
                          <span className={`flex h-7 w-7 items-center justify-center rounded-full font-num text-num-s ${isToday ? "bg-deep text-on-deep" : color} ${isSel && isToday ? "ring-2 ring-sea ring-offset-2" : ""}`}>
                            {parseYmd(ymd).day}
                          </span>
                          <span className="mt-1 flex h-[5px] gap-[3px]" aria-hidden>
                            {Array.from({ length: Math.min(n, 3) }).map((_, i) => (
                              <span key={i} className="h-[5px] w-[5px] rounded-full bg-exit" />
                            ))}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 flex items-center gap-1.5 px-2 text-label text-ink-secondary">
            <span className="h-[5px] w-[5px] rounded-full bg-exit" aria-hidden /> 점 개수 = 그날 열리는 장 수
          </p>
        </Card>

        <section className="mt-6" aria-labelledby="day-title" aria-live="polite">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="day-title" className="text-heading">
              {parseYmd(selected).day}일 {WEEKDAYS[dayOfWeek(selected)]}요일
            </h2>
            <span className="flex items-center gap-1.5">
              {list.length > 0 && selected >= today && <Chip tone={dday(selected, today).tone}>{dday(selected, today).label}</Chip>}
              <Chip tone={list.length ? "citrus" : "neutral"}>{list.length ? `${list.length}곳 열려요` : "장 없음"}</Chip>
            </span>
          </div>
          <Card className="px-1 py-1">
            {list.length === 0 ? (
              <EmptyState title="이날은 열리는 오일장이 없어요" body="점이 있는 날을 눌러 보세요." />
            ) : (
              <ul className="divide-y divide-line">
                {list.map(({ market: m, uncertain, km }) => (
                  <li key={m.id} className="flex items-center">
                    <div className="min-w-0 flex-1">
                    <RowLink href={`/market/${m.id}`} label={`${m.name}, ${daysLabel(m)}, ${m.verified && !uncertain ? "확인됨" : "확인 필요"}`}>
                      <PlacePhoto name={m.name} size={48} icon={Store} />
                      {/* 좁은 화면(320px)에서도 시장 이름이 잘리지 않게 확인 표시는 이름 아래 줄에 둔다 */}
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-medium break-keep">{m.name}</span>
                        <span className="block text-caption break-keep text-ink-secondary">
                          {daysLabel(m)} · {m.area.replace(/^(제주시|서귀포시) /, "")}
                          {km != null ? ` · ${place.name}에서 ${kmLabel(km)}` : ""}
                        </span>
                        <span className="mt-1 block">{m.verified && !uncertain ? <Chip tone="ok">확인됨</Chip> : <Chip tone="warn">확인 필요</Chip>}</span>
                      </span>
                    </RowLink>
                    </div>
                    <HeartButton item={{ kind: "market", id: m.id, title: m.name, addedAt: "" }} name={m.name} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {parseYmd(selected).day === 31 && (
            <div className="mt-3">
              <Notice>{marketData.global_notes.day31}</Notice>
            </div>
          )}
          <p className="mt-3 text-caption text-ink-secondary">{marketData.global_notes.holiday}</p>
        </section>
      </div>
    </main>
  );
}
