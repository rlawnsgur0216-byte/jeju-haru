"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Store } from "lucide-react";
import { dayOfWeek, formatRange, kst, parseYmd, rollingGrid, WEEKDAYS, toValidYmd } from "@/lib/date";
import { marketData, marketsOn, daysLabel, marketsOnDays, sortByDistance, kmLabel, dday } from "@/lib/markets";
import { usePlace } from "../PlaceProvider";
import { MarketEventsSwitch } from "../MarketEventsSwitch";
import { Card, Chip, EmptyState, IconTile, LoadingBlock, Notice, PageHeader, RowLink } from "../ui";
import { PlacePhoto } from "../PlacePhoto";
import { HeartButton } from "../Interests";
import { useNow } from "../hooks";

export function MarketScreen() {
  const now = useNow();
  const { place } = usePlace();
  const params = useSearchParams();
  const initial = params.get("d");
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
  // 이번 주 일요일부터 5주를 한 판에(넘기기 없이 다음 달 초까지). 지난 날은 흐리게, 고를 수 없게
  const weeks = rollingGrid(today, 5);
  const days = weeks.flat();
  const first = days[0].ymd;
  const last = days[days.length - 1].ymd;
  const counts = marketsOnDays(days.map((d) => d.ymd), undefined, filter ?? undefined);
  // 주소로 받은 날(?d=)은 오늘~달력 끝 안일 때만, 아니면 오늘
  const selected = picked && picked >= today && picked <= last ? picked : today;
  // 고른 동네에서 가까운 순서(동네 대표 지점끼리 직선거리)
  const list = sortByDistance(marketsOn(selected, undefined, filter ?? undefined), place);

  return (
    <main id="main" className="pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <div className="px-5">
        <PageHeader eyebrow={`${formatRange(today, last)} · 5주`} title="장터 달력" />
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
          <table className="w-full table-fixed border-separate border-spacing-y-0.5" aria-label={`${formatRange(first, last)} 장터 달력`}>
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
                  {week.map(({ ymd, past, monthStart }) => {
                    const dow = dayOfWeek(ymd);
                    const n = past ? 0 : (counts[ymd]?.length ?? 0);
                    const isToday = ymd === today;
                    const isSel = ymd === selected && !past;
                    const color = past ? "text-ink-tertiary" : dow === 0 ? "text-risk" : dow === 6 ? "text-sea" : "text-ink-primary";
                    const { month, day } = parseYmd(ymd);
                    return (
                      <td key={ymd} className="p-0 text-center">
                        <button
                          type="button"
                          disabled={past}
                          onClick={() => setPicked(ymd)}
                          aria-pressed={isSel}
                          aria-label={`${month}월 ${day}일, ${past ? "지난 날" : `장 ${n}곳`}${isToday ? ", 오늘" : ""}`}
                          className={`relative mx-auto flex h-12 w-full max-w-11 flex-col items-center justify-start rounded-r12 pt-1 ${isSel && !isToday ? "bg-sea-soft" : ""} ${past ? "" : "hover:bg-bg-base"}`}
                        >
                          <span className={`flex h-7 w-7 items-center justify-center rounded-full font-num text-num-s ${isToday ? "bg-deep text-on-deep" : color} ${isSel && isToday ? "ring-2 ring-sea ring-offset-2" : ""}`}>
                            {day}
                          </span>
                          {/* 달이 바뀌는 칸(1일, 맨 첫 칸)엔 작은 달 이름 */}
                          {monthStart && <span className="absolute -top-1.5 -left-0.5 font-num text-label leading-none font-semibold text-citrus-ink" aria-hidden>{month}월</span>}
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
        </Card>

        <section className="mt-6" aria-labelledby="day-title" aria-live="polite">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="day-title" className="text-heading">
              {parseYmd(selected).month}월 {parseYmd(selected).day}일 {WEEKDAYS[dayOfWeek(selected)]}요일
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
