"use client";
import type { EventsPayload } from "@/lib/events/types";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { WeatherPayload } from "@/lib/weather/types";
import type { SeaPayload } from "@/lib/sea/types";

/** 온라인/오프라인 */
export function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** 지금 시각(1분마다 갱신). 서버 렌더와 어긋나지 않도록 첫 값은 null */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 클라이언트 시각으로 시작
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

type State<T> =
  | { status: "loading"; data: null; error: null }
  | { status: "ok"; data: T; error: null }
  | { status: "stale"; data: T; error: string }
  | { status: "error"; data: null; error: string };

/** 서버 자료를 받고, 마지막 성공 자료를 기기에 남겨 실패·오프라인 때 보여 준다(위치·대화 같은 개인정보는 담지 않는다) */
/** 서버가 알려 준 실패 이유(한국어 문장). 네트워크 오류와 구분해 화면에 그대로 보여 준다. */
class ServerError extends Error {}

function useServerData<T extends { stale?: boolean; notice?: string }>(
  path: string,
  saveKey: string,
  label: string,
  shouldSave: (d: T) => boolean,
  enabled: boolean,
) {
  const [state, setState] = useState<State<T>>({ status: "loading", data: null, error: null });
  const [nonce, setNonce] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const shownFor = useRef<string | null>(null); // 지금 화면에 있는 자료의 경로

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const loadSaved = (): T | null => {
      try {
        const raw = localStorage.getItem(saveKey);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        return null;
      }
    };
    // 같은 경로를 새로고침할 때는 보던 내용을 그대로 두고 돌아가는 아이콘만 보여 준다. 동네가 바뀌면 처음부터 불러온다.
    const keep = shownFor.current === path;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 새 요청 시작 표시
    if (keep) setRefreshing(true);
    else setState({ status: "loading", data: null, error: null });
    const sim = new URLSearchParams(location.search).get("simulate");
    fetch(`${path}${sim ? `&simulate=${sim}` : ""}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body || body.error) throw body?.error ? new ServerError(String(body.error)) : new Error(`HTTP ${res.status}`);
        return body as T;
      })
      .then((data) => {
        if (!alive) return;
        if (shouldSave(data)) localStorage.setItem(saveKey, JSON.stringify(data));
        shownFor.current = path;
        setRefreshing(false);
        setState(data.stale ? { status: "stale", data, error: data.notice ?? "최신이 아니에요" } : { status: "ok", data, error: null });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        const saved = loadSaved();
        // 서버가 이유를 알려 주면 그 문장을, 아니면 "○○를 불러오지 못했어요."
        const msg = !navigator.onLine ? "오프라인이에요." : err instanceof ServerError ? `${err.message.replace(/[.\s]*$/, "")}.` : `${label}를 불러오지 못했어요.`;
        setRefreshing(false);
        shownFor.current = saved ? path : null;
        if (saved) setState({ status: "stale", data: { ...saved, stale: true }, error: `${msg} 마지막으로 받은 자료를 보여 드려요.` });
        else if (keep) {
          // 저장해 둔 자료(데모 등)가 없어도, 새로고침 전에 보던 내용은 그대로 두고 알린다
          shownFor.current = path;
          setState((prev) => (prev.data ? { status: "stale", data: prev.data, error: `${msg} 전에 받은 자료를 보여 드려요.` } : { status: "error", data: null, error: msg }));
        } else setState({ status: "error", data: null, error: msg });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 경로·키가 바뀔 때만 다시 받는다
  }, [path, saveKey, nonce, enabled]);

  return { ...state, retry, refreshing };
}

/** 날씨: 서버(/api/weather) */
export function useWeather(placeId: string, enabled = true) {
  return useServerData<WeatherPayload>(`/api/weather?loc=${encodeURIComponent(placeId)}`, `jh.weather.${placeId}`, "날씨", (d) => d.mode === "live", enabled);
}

/** 바다·하늘(특보, 미세먼지, 섬 배편, 일출·일몰, 물때): 서버(/api/sea) */
export function useSea(placeId: string, enabled = true) {
  return useServerData<SeaPayload & { stale?: boolean; notice?: string }>(
    `/api/sea?loc=${encodeURIComponent(placeId)}`,
    `jh.sea.${placeId}`,
    "바다·하늘 자료",
    (d) => [d.warnings, d.air, d.ferry, d.sun, d.tide].some((p) => p.status === "live"),
    enabled,
  );
}

/** 제주 행사(한국관광공사): 서버(/api/events). 동네와 상관없이 제주 전체 */
export function useEvents(enabled = true) {
  return useServerData<EventsPayload>("/api/events?all=1", "jh.events", "행사 정보", (d) => d.mode === "live", enabled);
}
