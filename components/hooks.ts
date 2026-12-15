"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { WeatherPayload } from "@/lib/weather/types";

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

type State =
  | { status: "loading"; data: null; error: null }
  | { status: "ok"; data: WeatherPayload; error: null }
  | { status: "stale"; data: WeatherPayload; error: string }
  | { status: "error"; data: null; error: string };

const saveKey = (id: string) => `jh.weather.${id}`;

/** 날씨: 서버(/api/weather)에서 받고, 마지막 성공 자료를 기기에 남겨 실패·오프라인 때 보여 준다 */
export function useWeather(placeId: string, enabled = true) {
  const [state, setState] = useState<State>({ status: "loading", data: null, error: null });
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const loadSaved = (): WeatherPayload | null => {
      try {
        const raw = localStorage.getItem(saveKey(placeId));
        return raw ? (JSON.parse(raw) as WeatherPayload) : null;
      } catch {
        return null;
      }
    };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 새 요청 시작 표시
    setState({ status: "loading", data: null, error: null });
    const sim = new URLSearchParams(location.search).get("simulate");
    fetch(`/api/weather?loc=${encodeURIComponent(placeId)}${sim ? `&simulate=${sim}` : ""}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body || body.error) throw new Error(body?.error ?? `HTTP ${res.status}`);
        return body as WeatherPayload;
      })
      .then((data) => {
        if (!alive) return;
        if (data.mode === "live") localStorage.setItem(saveKey(placeId), JSON.stringify(data));
        setState(data.stale ? { status: "stale", data, error: data.notice ?? "최신이 아니에요" } : { status: "ok", data, error: null });
      })
      .catch(() => {
        if (!alive) return;
        const saved = loadSaved();
        const msg = navigator.onLine ? "날씨를 불러오지 못했어요." : "오프라인이에요.";
        if (saved) setState({ status: "stale", data: { ...saved, stale: true }, error: `${msg} 마지막으로 받은 자료를 보여 드려요.` });
        else setState({ status: "error", data: null, error: msg });
      });
    return () => {
      alive = false;
    };
  }, [placeId, nonce, enabled]);

  return { ...state, retry };
}
