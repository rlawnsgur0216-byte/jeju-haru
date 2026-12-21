"use client";
// 관심 등록 하트: 누르면 기기에만 저장(로그인 불필요). 같은 기기의 다른 화면·탭에도 바로 반영된다.
import { useCallback, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Toast } from "./Toast";
import { Heart } from "lucide-react";
import { INTEREST_KEY, interestKey, parseInterests, toggleInterest, type Interest } from "@/lib/interests";
import { kst } from "@/lib/date";

const EVENT = "jh-interests";
let cacheRaw: string | null | undefined;
let cacheList: Interest[] = [];

function read(): Interest[] {
  const raw = typeof localStorage !== "undefined" ? localStorage.getItem(INTEREST_KEY) : null;
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheList = parseInterests(raw);
  }
  return cacheList;
}
function subscribe(cb: () => void) {
  const on = (e: Event) => {
    if (e instanceof StorageEvent && e.key !== INTEREST_KEY) return;
    cb();
  };
  window.addEventListener("storage", on);
  window.addEventListener(EVENT, on);
  return () => {
    window.removeEventListener("storage", on);
    window.removeEventListener(EVENT, on);
  };
}
const EMPTY: Interest[] = [];

export function useInterests() {
  const list = useSyncExternalStore(subscribe, read, () => EMPTY);
  /** 등록되면 "on", 해제되면 "off", 저장 못 하면 "fail" */
  const toggle = useCallback((item: Interest): "on" | "off" | "fail" => {
    try {
      const next = toggleInterest(read(), { ...item, addedAt: new Date().toISOString() }, kst().ymd);
      localStorage.setItem(INTEREST_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT));
      return next.some((x) => interestKey(x) === interestKey(item)) ? "on" : "off";
    } catch {
      /* 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)는 하트가 바뀌지 않는다 */
      return "fail";
    }
  }, []);
  const has = useCallback((kind: Interest["kind"], id: string) => list.some((x) => interestKey(x) === `${kind}:${id}`), [list]);
  return { list, toggle, has };
}

/** 44px 하트 버튼. 목록 줄 안에 있어도 줄 링크가 눌리지 않게 막는다. */
export function HeartButton({ item, name, className = "" }: { item: Interest; name: string; className?: string }) {
  const { has, toggle } = useInterests();
  const on = has(item.kind, item.id);
  const [msg, setMsg] = useState<string | null>(null);
  const done = useCallback(() => setMsg(null), []);
  return (
    <>
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `${name} 관심 해제` : `${name} 관심 등록(하루 전과 당일에 알림)`}
      title={on ? "관심 해제" : "관심 등록"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const r = toggle(item);
        setMsg(r === "on" ? "관심 등록했어요 · 하루 전과 당일에 알려 드려요" : r === "off" ? "관심 등록을 해제했어요" : "이 브라우저에서는 저장할 수 없어요");
      }}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-bg-sunken ${className}`}
    >
      <Heart size={22} strokeWidth={1.75} className={on ? "fill-citrus text-citrus-ink" : "text-ink-tertiary"} aria-hidden />
    </button>
    {/* 카드 안의 움직임·잘림에 영향받지 않게 화면 맨 위(body)에 띄운다 */}
    {msg && createPortal(<Toast message={msg} onDone={done} ms={1800} />, document.body)}
    </>
  );
}
