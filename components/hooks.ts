"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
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
function useServerData<T extends { stale?: boolean; notice?: string }>(
  path: string,
  saveKey: string,
  label: string,
  shouldSave: (d: T) => boolean,
  enabled: boolean,
) {
  const [state, setState] = useState<State<T>>({ status: "loading", data: null, error: null });
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((n) => n + 1), []);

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 새 요청 시작 표시
    setState({ status: "loading", data: null, error: null });
    const sim = new URLSearchParams(location.search).get("simulate");
    fetch(`${path}${sim ? `&simulate=${sim}` : ""}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body || body.error) throw new Error(body?.error ?? `HTTP ${res.status}`);
        return body as T;
      })
      .then((data) => {
        if (!alive) return;
        if (shouldSave(data)) localStorage.setItem(saveKey, JSON.stringify(data));
        setState(data.stale ? { status: "stale", data, error: data.notice ?? "최신이 아니에요" } : { status: "ok", data, error: null });
      })
      .catch(() => {
        if (!alive) return;
        const saved = loadSaved();
        const msg = navigator.onLine ? `${label}를 불러오지 못했어요.` : "오프라인이에요.";
        if (saved) setState({ status: "stale", data: { ...saved, stale: true }, error: `${msg} 마지막으로 받은 자료를 보여 드려요.` });
        else setState({ status: "error", data: null, error: msg });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 경로·키가 바뀔 때만 다시 받는다
  }, [path, saveKey, nonce, enabled]);

  return { ...state, retry };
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
