"use client";
// 홈 "오늘 할 일" 탭.
// 1) 제주하루가 챙긴 일: 특보·배출·빨래(날씨)·관심 등록·근처 장날로 자동으로 채운다(lib/autotodo.ts). 체크·숨김은 기기에만.
// 2) 내가 적은 일: 직접 적고 체크·지우기, 어제 못 한 일 가져오기(lib/mytodo.ts). 이 기기에만 저장한다.
import { useCallback, useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarHeart, Check, ChevronRight, ClipboardList, Plus, Shirt, Store, Trash2, Undo2, X, type LucideIcon } from "lucide-react";
import { formatMonthDay, type Ymd } from "@/lib/date";
import { kmLabel, marketsOn, splitNearby } from "@/lib/markets";
import { wasteForDate } from "@/lib/waste";
import { todayView } from "@/lib/weather/dayView";
import type { Place } from "@/lib/locations";
import { buildAutoTodo, type AutoKind, type AutoTodo } from "@/lib/autotodo";
import {
  addMyTodo,
  AUTO_KEY,
  carryOver,
  hideAuto,
  leftovers,
  MYTODO_DAY_MAX,
  MYTODO_KEY,
  MYTODO_TEXT_MAX,
  parseAuto,
  parseMyTodo,
  removeMyTodo,
  showAllAuto,
  toggleAuto,
  toggleMyTodo,
} from "@/lib/mytodo";
import { Card } from "./ui";
import { RouteCard } from "./RouteCard";
import { useInterests } from "./Interests";
import type { useSea, useWeather } from "./hooks";

const EVENT = "jh-mytodo";

/** localStorage 값 하나를 여러 화면이 함께 보도록(저장하면 바로 반영) */
function makeStore<T>(key: string, parse: (raw: string | null) => T, empty: T) {
  let cacheRaw: string | null | undefined;
  let cache: T = empty;
  const read = () => {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      cache = parse(raw);
    }
    return cache;
  };
  const subscribe = (cb: () => void) => {
    const on = (e: Event) => {
      if (e instanceof StorageEvent && e.key !== key) return;
      cb();
    };
    window.addEventListener("storage", on);
    window.addEventListener(EVENT, on);
    return () => {
      window.removeEventListener("storage", on);
      window.removeEventListener(EVENT, on);
    };
  };
  return { read, subscribe, empty };
}
const myStore = makeStore(MYTODO_KEY, parseMyTodo, {});
const autoStore = makeStore(AUTO_KEY, parseAuto, {});

function useStored<T>(store: ReturnType<typeof makeStore<T>>, key: string) {
  const value = useSyncExternalStore(store.subscribe, store.read, () => store.empty);
  const save = useCallback(
    (next: T | null) => {
      if (!next) return false;
      try {
        localStorage.setItem(key, JSON.stringify(next));
        window.dispatchEvent(new Event(EVENT));
        return true;
      } catch {
        return false;
      }
    },
    [key],
  );
  return [value, save] as const;
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const ICON: Record<AutoKind, LucideIcon> = { 안전: AlertTriangle, 배출: Trash2, 빨래: Shirt, 관심: CalendarHeart, 장: Store };
const ICON_TONE: Record<AutoKind, string> = { 안전: "text-warn", 배출: "text-citrus", 빨래: "text-sea", 관심: "text-citrus", 장: "text-citrus" };

function CheckDot({ on }: { on: boolean }) {
  return (
    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${on ? "border-ok bg-ok text-on-deep" : "border-ink-tertiary"}`} aria-hidden>
      {on && <Check size={14} strokeWidth={2.5} />}
    </span>
  );
}

function Row({ children, onToggle, done, label, href, onRemove, removeLabel }: { children: ReactNode; onToggle: () => void; done: boolean; label: string; href?: string; onRemove: () => void; removeLabel: string }) {
  return (
    <li className="flex items-center border-t border-line first:border-t-0">
      <button type="button" role="checkbox" aria-checked={done} aria-label={label} onClick={onToggle} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1.5 text-left">
        <CheckDot on={done} />
        <span className="min-w-0">{children}</span>
      </button>
      {href &&
        (href.startsWith("/") ? (
          <Link href={href} aria-label={`${label} 자세히`} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-tertiary">
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
          </Link>
        ) : (
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} 공식 안내(새 창)`} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-tertiary">
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
          </a>
        ))}
      <button type="button" onClick={onRemove} aria-label={removeLabel} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-tertiary">
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </li>
  );
}

export function MyTodoCard({
  today,
  now,
  place,
  weather,
  sea,
}: {
  today: Ymd;
  now: Date;
  place: Place;
  weather: ReturnType<typeof useWeather>;
  sea: ReturnType<typeof useSea>;
}) {
  const [days, saveMine] = useStored(myStore, MYTODO_KEY);
  const [autoDays, saveAuto] = useStored(autoStore, AUTO_KEY);
  const { list: interests } = useInterests();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const inputId = useId();

  // 자동 할 일: 받은 자료로만 만든다(불러오는 중·못 받은 자료는 줄을 만들지 않음)
  const w = weather.data ?? null;
  const demoWeather = w?.mode === "demo";
  const near = splitNearby(marketsOn(today), place).near.slice(0, 1).map(({ market, km }) => ({ id: market.id, name: market.name, km: kmLabel(km) || "거리 모름" }));
  const auto: AutoTodo[] = buildAutoTodo({
    today,
    warnings: sea.data?.warnings.data?.items.map((x) => x.name),
    wasteChips: wasteForDate(today, place.city).homeAllowedChips,
    weather: w ? todayView(w, now) : null,
    interests,
    nearMarkets: near,
  }).map((a) => (a.kind === "빨래" && demoWeather ? { ...a, note: `${a.note} · 데모 날씨` } : a));
  const st = autoDays[today] ?? { done: [], hidden: [] };
  const shownAuto = auto.filter((a) => !st.hidden.includes(a.id));
  const hiddenN = auto.length - shownAuto.length;

  const items = days[today] ?? [];
  const left = leftovers(days, today);
  const total = shownAuto.length + items.length;
  const doneN = shownAuto.filter((a) => st.done.includes(a.id)).length + items.filter((x) => x.done).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setMsg("일정을 적어 주세요.");
    if (items.length >= MYTODO_DAY_MAX) return setMsg(`하루 ${MYTODO_DAY_MAX}개까지 적을 수 있어요.`);
    if (!saveMine(addMyTodo(days, today, text, newId()))) return setMsg("이 브라우저에서는 저장할 수 없어요.");
    setText("");
    setMsg(null);
  };

  return (
    <Card className="px-4 pt-4 pb-3" aria-labelledby="mytodo-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="mytodo-title" className="flex items-center gap-2 text-heading">
          <ClipboardList size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘의 일정
        </h2>
        <span className="font-num text-caption text-ink-secondary">
          {formatMonthDay(today)}
          {total > 0 && ` · ${doneN}/${total} 완료`}
        </span>
      </div>

      <div className="mt-3">
        <RouteCard place={place} now={now} weather={w} sea={sea.data ?? null} />
      </div>

      <h3 className="mt-4 text-label font-semibold text-ink-secondary">제주하루가 챙긴 일</h3>
      {shownAuto.length === 0 ? (
        <p className="py-2 text-caption text-ink-secondary">{auto.length ? "모두 숨겼어요." : "오늘 챙길 일을 찾는 중이거나, 받은 자료가 없어요."}</p>
      ) : (
        <ul className="mt-1">
          {shownAuto.map((a) => {
            const I = ICON[a.kind];
            const done = st.done.includes(a.id);
            return (
              <Row
                key={a.id}
                label={a.text}
                done={done}
                href={a.href}
                onToggle={() => saveAuto(toggleAuto(autoDays, today, a.id))}
                onRemove={() => saveAuto(hideAuto(autoDays, today, a.id))}
                removeLabel={`${a.text} 오늘은 숨기기`}
              >
                <span className={`flex items-center gap-1.5 break-keep text-body ${done ? "text-ink-tertiary line-through" : "text-ink-primary"}`}>
                  <I size={16} strokeWidth={1.75} className={`shrink-0 ${ICON_TONE[a.kind]}`} aria-hidden />
                  {a.text}
                </span>
                {a.note && <span className="block break-keep text-caption text-ink-secondary">{a.note}</span>}
              </Row>
            );
          })}
        </ul>
      )}
      {hiddenN > 0 && (
        <button type="button" onClick={() => saveAuto(showAllAuto(autoDays, today))} className="inline-flex min-h-11 items-center text-caption font-medium text-sea">
          숨긴 {hiddenN}개 다시 보기
        </button>
      )}

      <h3 className="mt-3 text-label font-semibold text-ink-secondary">내가 적은 일</h3>
      <form onSubmit={submit} className="mt-1.5 flex items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          오늘의 일정 적기
        </label>
        <input
          id={inputId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MYTODO_TEXT_MAX}
          placeholder="예: 동문시장 들르기"
          enterKeyHint="done"
          className="min-h-11 min-w-0 flex-1 rounded-r12 border border-line bg-bg-raised px-3 text-body text-ink-primary placeholder:text-ink-tertiary"
        />
        <button type="submit" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-r12 bg-deep px-3 text-body font-medium text-on-deep">
          <Plus size={18} strokeWidth={1.75} aria-hidden /> 추가
        </button>
      </form>
      {msg && (
        <p role="status" className="mt-1 text-caption text-warn">
          {msg}
        </p>
      )}
      {left.length > 0 && (
        <button type="button" onClick={() => saveMine(carryOver(days, today, () => newId()))} className="mt-1 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea">
          <Undo2 size={16} strokeWidth={1.75} aria-hidden /> 어제 못 한 일 {left.length}개 가져오기
        </button>
      )}
      {items.length === 0 ? (
        <p className="py-3 text-center text-caption text-ink-secondary">오늘 하기로 한 일을 적어 보세요.</p>
      ) : (
        <ul className="mt-1">
          {items.map((it) => (
            <Row
              key={it.id}
              label={it.text}
              done={it.done}
              onToggle={() => saveMine(toggleMyTodo(days, today, it.id))}
              onRemove={() => saveMine(removeMyTodo(days, today, it.id))}
              removeLabel={`${it.text} 지우기`}
            >
              <span className={`block break-keep text-body ${it.done ? "text-ink-tertiary line-through" : "text-ink-primary"}`}>{it.text}</span>
            </Row>
          ))}
        </ul>
      )}
      <p className="mt-1 text-label text-ink-tertiary">체크한 것은 이 기기에만 저장돼요 · 자동 할 일은 날마다 새로 채워져요</p>
    </Card>
  );
}
