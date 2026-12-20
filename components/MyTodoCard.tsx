"use client";
// 홈 "오늘 할 일" 탭: 내가 오늘 하기로 적은 일 + 관심 등록한 것 중 오늘 열리는 행사·장. 이 기기에만 저장한다(lib/mytodo.ts).
import { useCallback, useId, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { CalendarHeart, Check, ClipboardList, Plus, Undo2, X } from "lucide-react";
import { formatMonthDay, type Ymd } from "@/lib/date";
import { marketById, upcomingDates } from "@/lib/markets";
import type { Interest } from "@/lib/interests";
import {
  addMyTodo,
  carryOver,
  leftovers,
  MYTODO_DAY_MAX,
  MYTODO_KEY,
  MYTODO_TEXT_MAX,
  parseMyTodo,
  removeMyTodo,
  toggleMyTodo,
  type MyTodoDays,
} from "@/lib/mytodo";
import { Card } from "./ui";
import { useInterests } from "./Interests";

const EVENT = "jh-mytodo";
let cacheRaw: string | null | undefined;
let cacheDays: MyTodoDays = {};
const EMPTY: MyTodoDays = {};

function read(): MyTodoDays {
  const raw = typeof localStorage !== "undefined" ? localStorage.getItem(MYTODO_KEY) : null;
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheDays = parseMyTodo(raw);
  }
  return cacheDays;
}
function subscribe(cb: () => void) {
  const on = (e: Event) => {
    if (e instanceof StorageEvent && e.key !== MYTODO_KEY) return;
    cb();
  };
  window.addEventListener("storage", on);
  window.addEventListener(EVENT, on);
  return () => {
    window.removeEventListener("storage", on);
    window.removeEventListener(EVENT, on);
  };
}
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function useMyTodo() {
  const days = useSyncExternalStore(subscribe, read, () => EMPTY);
  /** 저장했으면 true, 저장소를 못 쓰면 false */
  const save = useCallback((next: MyTodoDays | null) => {
    if (!next) return false;
    try {
      localStorage.setItem(MYTODO_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT));
      return true;
    } catch {
      return false;
    }
  }, []);
  return { days, save };
}

/** 관심 등록한 행사·오일장 중 오늘 열리는 것 */
function todayInterests(list: Interest[], today: Ymd) {
  const out: { key: string; title: string; sub: string; href?: string }[] = [];
  for (const it of list) {
    if (it.kind === "event") {
      if (it.start <= today && today <= it.end) out.push({ key: `e:${it.id}`, title: it.title, sub: `행사 · ${formatMonthDay(it.start)}~${formatMonthDay(it.end)}`, href: it.link });
    } else {
      const m = marketById(it.id);
      if (m && upcomingDates(m, today, 1)[0] === today) out.push({ key: `m:${it.id}`, title: m.name, sub: "오늘 장날", href: `/market/${m.id}` });
    }
  }
  return out;
}

export function MyTodoCard({ today }: { today: Ymd }) {
  const { days, save } = useMyTodo();
  const { list: interests } = useInterests();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const inputId = useId();
  const items = days[today] ?? [];
  const left = leftovers(days, today);
  const fav = todayInterests(interests, today);
  const doneN = items.filter((x) => x.done).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setMsg("할 일을 적어 주세요.");
    if (items.length >= MYTODO_DAY_MAX) return setMsg(`하루 ${MYTODO_DAY_MAX}개까지 적을 수 있어요.`);
    if (!save(addMyTodo(days, today, text, newId()))) return setMsg("이 브라우저에서는 저장할 수 없어요.");
    setText("");
    setMsg(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <Card className="px-4 pt-4 pb-3" aria-labelledby="mytodo-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="mytodo-title" className="flex items-center gap-2 text-heading">
            <ClipboardList size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘 할 일
          </h2>
          <span className="font-num text-caption text-ink-secondary">
            {formatMonthDay(today)}
            {items.length > 0 && ` · ${doneN}/${items.length} 완료`}
          </span>
        </div>

        <form onSubmit={submit} className="mt-3 flex items-center gap-2">
          <label htmlFor={inputId} className="sr-only">
            오늘 할 일 적기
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
          <button
            type="button"
            onClick={() => save(carryOver(days, today, () => newId()))}
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea"
          >
            <Undo2 size={16} strokeWidth={1.75} aria-hidden /> 어제 못 한 일 {left.length}개 가져오기
          </button>
        )}

        {items.length === 0 ? (
          <p className="py-4 text-center text-caption text-ink-secondary">아직 적은 일이 없어요. 오늘 하기로 한 일을 적어 보세요.</p>
        ) : (
          <ul className="mt-2 flex flex-col">
            {items.map((it) => (
              <li key={it.id} className="flex items-center gap-1 border-t border-line first:border-t-0">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={it.done}
                  onClick={() => save(toggleMyTodo(days, today, it.id))}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1 text-left"
                >
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${it.done ? "border-ok bg-ok text-on-deep" : "border-ink-tertiary"}`}
                    aria-hidden
                  >
                    {it.done && <Check size={14} strokeWidth={2.5} />}
                  </span>
                  <span className={`min-w-0 break-keep text-body ${it.done ? "text-ink-tertiary line-through" : "text-ink-primary"}`}>{it.text}</span>
                </button>
                <button
                  type="button"
                  onClick={() => save(removeMyTodo(days, today, it.id))}
                  aria-label={`${it.text} 지우기`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-tertiary"
                >
                  <X size={18} strokeWidth={1.75} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-label text-ink-tertiary">이 기기에만 저장돼요 · 14일 지난 기록은 지워져요</p>
      </Card>

      <Card className="px-4 pt-4 pb-3" aria-labelledby="mytodo-fav-title">
        <h2 id="mytodo-fav-title" className="flex items-center gap-2 text-heading">
          <CalendarHeart size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘 관심 일정
        </h2>
        {fav.length === 0 ? (
          <p className="py-3 text-caption text-ink-secondary">
            관심 등록(하트)한 행사·오일장 중 오늘 열리는 것이 없어요.{" "}
            <Link href="/events" className="inline-flex min-h-11 items-center font-medium text-sea">
              행사 보러 가기
            </Link>
          </p>
        ) : (
          <ul className="mt-1">
            {fav.map((f) => {
              const body = (
                <>
                  <span className="block truncate text-body font-medium text-ink-primary">{f.title}</span>
                  <span className="block truncate text-caption text-ink-secondary">{f.sub}</span>
                </>
              );
              return (
                <li key={f.key} className="border-t border-line first:border-t-0">
                  {f.href ? (
                    f.href.startsWith("/") ? (
                      <Link href={f.href} className="block min-h-11 py-2">
                        {body}
                      </Link>
                    ) : (
                      <a href={f.href} target="_blank" rel="noopener noreferrer" className="block min-h-11 py-2">
                        {body}
                        <span className="sr-only">(새 창)</span>
                      </a>
                    )
                  ) : (
                    <div className="py-2">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
