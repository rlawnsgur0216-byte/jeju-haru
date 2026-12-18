"use client";
// 내 제주 설정을 기기에서 읽고 쓴다(같은 기기의 다른 화면·탭에도 바로 반영). 서버로 보내지 않는다.
import { useCallback, useSyncExternalStore } from "react";
import { parseStay, STAY_KEY, type Stay } from "@/lib/stay";

const EVENT = "jh-stay";
let cacheRaw: string | null | undefined;
let cache: Stay = {};
const EMPTY: Stay = {};

function read(): Stay {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STAY_KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cache = parseStay(raw);
  }
  return cache;
}
function subscribe(cb: () => void) {
  const on = (e: Event) => {
    if (e instanceof StorageEvent && e.key !== STAY_KEY) return;
    cb();
  };
  window.addEventListener("storage", on);
  window.addEventListener(EVENT, on);
  return () => {
    window.removeEventListener("storage", on);
    window.removeEventListener(EVENT, on);
  };
}

export function useStay() {
  const stay = useSyncExternalStore(subscribe, read, () => EMPTY);
  const save = useCallback((next: Stay): boolean => {
    try {
      if (!next.home && !next.arrive && !next.depart) localStorage.removeItem(STAY_KEY);
      else localStorage.setItem(STAY_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT));
      return true;
    } catch {
      return false; // 사생활 보호 모드 등 저장소를 못 쓰는 브라우저
    }
  }, []);
  return { stay, save };
}
