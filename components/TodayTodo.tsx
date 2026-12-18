"use client";
// 홈 맨 위 "오늘 할 일 · 조심할 일"(최대 4줄). 계산과 문장은 lib/todo.ts, 자료는 홈이 이미 받는 것(날씨·바다·행사)을 그대로 쓴다.
import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarHeart,
  ChevronDown,
  ClipboardList,
  CloudSun,
  Store,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { kst } from "@/lib/date";
import { disposalNow, wasteForDate } from "@/lib/waste";
import { marketsOn, sortByDistance } from "@/lib/markets";
import {
  buildTodo,
  type TodoInput,
  type TodoKind,
  type TodoLine,
} from "@/lib/todo";
import { todayView } from "@/lib/weather/dayView";
import type { Place } from "@/lib/locations";
import type { EventsPayload } from "@/lib/events/types";
import { Card } from "./ui";
import type { useSea, useWeather } from "./hooks";

const ICON: Record<TodoKind, LucideIcon> = {
  특보: AlertTriangle,
  예비특보: AlertTriangle,
  배출: Trash2,
  날씨: CloudSun,
  장날: Store,
  행사: CalendarHeart,
};
const TONE: Record<TodoLine["tone"], string> = {
  risk: "text-risk",
  warn: "text-warn",
  sea: "text-sea",
  ok: "text-ok",
  muted: "text-ink-tertiary",
};

/** 접었을 때 보이는 줄 수(안전 항목이 먼저라 특보·예비특보는 접혀도 보인다) */
const FOLDED = 2;

const clock = (iso: string) => {
  const k = kst(new Date(iso));
  return `${k.hour}:${String(k.minute).padStart(2, "0")}`;
};

export function TodayTodo({
  now,
  place,
  weather,
  sea,
  events,
}: {
  now: Date;
  place: Place;
  weather: ReturnType<typeof useWeather>;
  sea: ReturnType<typeof useSea>;
  events: EventsPayload | null;
}) {
  const today = kst(now).ymd;
  const d = disposalNow(now);
  const w = wasteForDate(d.date, place.city);
  const input: TodoInput = {
    today,
    // 불러오는 중이면 undefined(줄 없음), 못 받았으면 null("확인 못 했어요")
    warnings:
      sea.status === "loading" ? undefined : (sea.data?.warnings.data ?? null),
    waste: w.rule ? { status: d.status, chips: w.homeAllowedChips } : null,
    weather:
      weather.status === "loading"
        ? undefined
        : weather.data
          ? {
              view: todayView(weather.data, now),
              staleAt:
                weather.status === "stale"
                  ? clock(weather.data.fetchedAt)
                  : null,
            }
          : null,
    markets: sortByDistance(marketsOn(today), place).map((m) => m.market.name),
    events: events?.mode === "live" ? events.events : [],
  };
  const [open, setOpen] = useState(false);
  const lines = buildTodo(input);
  const shown = open ? lines : lines.slice(0, FOLDED);
  const hidden = lines.length - shown.length;
  return (
    <Card className="px-4 py-3" aria-labelledby="todo-title">
      <h2
        id="todo-title"
        className="flex items-center gap-2 text-label font-semibold text-ink-secondary"
      >
        <ClipboardList
          size={16}
          strokeWidth={1.75}
          className="text-sea"
          aria-hidden
        />{" "}
        오늘 할 일 · 조심할 일
      </h2>
      {lines.length === 0 ? (
        <p className="mt-1 text-body text-ink-secondary">
          오늘 따로 챙길 일이 없어요.
        </p>
      ) : (
        <ul id="todo-list" className="mt-1">
          {shown.map((l) => {
            const I = ICON[l.kind];
            const body = (
              <>
                <I
                  size={18}
                  strokeWidth={1.75}
                  className={`mt-0.5 shrink-0 ${TONE[l.tone]}`}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 break-keep">
                  <span className="sr-only">{l.kind}: </span>
                  {l.text}
                </span>
              </>
            );
            return (
              <li key={l.id}>
                {l.href ? (
                  <Link
                    href={l.href}
                    className="flex min-h-11 items-start gap-2 py-1.5 text-body text-ink-primary"
                  >
                    {body}
                  </Link>
                ) : (
                  <p className="flex min-h-11 items-start gap-2 py-1.5 text-body text-ink-primary">
                    {body}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {lines.length > FOLDED && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="todo-list"
          className="flex min-h-11 w-full items-center justify-center gap-1 text-caption font-medium text-sea"
        >
          {open ? "접기" : `${hidden}개 더 보기`}
          <ChevronDown
            size={16}
            strokeWidth={1.75}
            className={open ? "rotate-180" : ""}
            aria-hidden
          />
        </button>
      )}
      {(open || lines.length <= FOLDED) && (
        <p className="mt-1 text-label text-ink-secondary">
          기상청 특보·예보, 제주도청 배출 규칙(마지막 확인{" "}
          {w.rule?.last_verified ?? "확인 필요"}), 오일장 자료로 앱이 계산했어요
          · 빨래 판단은 앱 기준 참고
        </p>
      )}
    </Card>
  );
}
