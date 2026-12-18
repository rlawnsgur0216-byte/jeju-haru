"use client";
// 장소 결과 한 줄 아래 "오늘의 조건"(바람·특보·물때·장날). 장소 종류별 규칙은 lib/search/conditions.ts.
// 가장 가까운 동네의 날씨·바다 자료를 서버(/api/weather, /api/sea)에서 받는다. 보내는 것은 동네 코드뿐이고 카카오 좌표는 보내지 않는다.
// 자료를 못 받거나 동네를 못 맞추면 줄을 숨긴다(오류를 띄우지 않음).
import { useEffect, useState } from "react";
import { CloudSun } from "lucide-react";
import type { Ymd } from "@/lib/date";
import { conditionParts, marketForName, placeKind, weatherPlaceFor } from "@/lib/search/conditions";
import { todayView } from "@/lib/weather/dayView";
import type { WeatherPayload } from "@/lib/weather/types";
import type { SeaPayload } from "@/lib/sea/types";

// 같은 동네 자료는 몇 분 동안 한 번만 받는다(메모리에만, 저장 안 함)
const TTL = 5 * 60 * 1000;
const cache = new Map<string, { at: number; p: Promise<unknown> }>();
function getJson<T>(url: string): Promise<T | null> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.p as Promise<T | null>;
  const p = fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  cache.set(url, { at: Date.now(), p });
  return p as Promise<T | null>;
}

export function PlaceConditions({ name, category, lat, lng, today, now }: { name: string; category: string; lat: number | null; lng: number | null; today: Ymd; now: Date }) {
  const kind = placeKind(name, category);
  const loc = kind && kind !== "market" ? weatherPlaceFor(lat, lng) : null;
  const [parts, setParts] = useState<string[]>([]);
  const [basis, setBasis] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!kind) return;
    if (kind === "market") {
      const m = marketForName(name);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 자료 계산 결과 표시
      setParts(m ? conditionParts("market", { today, market: m }) : []);
      setBasis(null);
      return;
    }
    if (!loc) return;
    Promise.all([getJson<WeatherPayload>(`/api/weather?loc=${loc.id}`), getJson<SeaPayload>(`/api/sea?loc=${loc.id}`)]).then(([w, s]) => {
      if (!alive) return;
      const view = w?.daily ? todayView(w, now) : null;
      const tide = s?.tide?.data?.days.find((d) => d.date === today) ?? null;
      const warnings = s?.warnings?.data ?? null;
      setParts(conditionParts(kind, { today, view, warnings, tide }));
      setBasis(`${loc.name} 예보 기준`);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 장소·날짜가 바뀔 때만
  }, [kind, loc?.id, name, today]);

  if (!kind || parts.length === 0) return null;
  return (
    <span className="mt-0.5 flex items-start gap-1 text-caption text-ink-primary">
      <CloudSun size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-sea" aria-hidden />
      <span>
        {parts.join(" · ")}
        {basis && <span className="text-ink-secondary"> ({basis})</span>}
      </span>
    </span>
  );
}
