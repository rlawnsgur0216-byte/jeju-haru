"use client";
// "오늘의 일정" 맨 위: 오늘의 추천 루트. 시간표 뼈대는 lib/route.ts(날씨 야외/실내·근처 장날·일몰),
// 장소는 고른 동네 근처를 카카오에서 실시간으로 찾는다(정확도순 앞 8곳 중 가까운 곳, 저장하지 않음). 누르면 앱 지도(/place).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bus, Car, Footprints, MapPin, PartyPopper, Route as RouteIcon, Store } from "lucide-react";
import { Chip, RefreshButton, SpinRing } from "./ui";
import { CardFooter, MoreButton, useMore } from "./MoreButton";
import { SourceNote } from "./SourceNote";
import { KAKAO_KEY, loadKakao } from "./kakao/loadKakao";
import { CLOSED, GROUPS, SEA_GROUPS, dedupeSpots, type Group } from "./OutingToday";
import { isRecommendable } from "@/lib/spots";
import { addrQueries, pickPlace, placeHref, venueName } from "@/lib/placeLink";
import { ongoingEvents } from "@/lib/events/parse";
import { useEvents } from "./hooks";
import { TRANSPORT_KEY, TRANSPORT_LABEL, parseTransport, planRoute, searchRadius, seededRandom, type RouteEvent, type RouteSearch, type RouteStop, type Transport } from "@/lib/route";
import { planFromView } from "@/lib/outing";
import { todayView } from "@/lib/weather/dayView";
import { kst } from "@/lib/date";
import { kmLabel, marketsOn, splitNearby } from "@/lib/markets";
import type { Place } from "@/lib/locations";
import type { WeatherPayload } from "@/lib/weather/types";
import type { SeaPayload } from "@/lib/sea/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const FOOD: Group = { key: "food", label: "식당", icon: Store, code: "FD6", radius: 5000, filter: /^음식점/ };
const DRINK = /술집|주점|호프|포차|이자카야|바\(BAR\)|칵테일/;

/** 도보용 동네 산책: 공원·산책로·숲길 */
const PARK: Group = { key: "park", label: "공원·산책로", icon: Footprints, query: "공원", radius: 1500, filter: /공원|산책|숲|올레|둘레길|수목원/ };

const GROUP_OF: Record<RouteSearch, Group> = {
  oreum: GROUPS.outdoor[0],
  park: PARK,
  sight: GROUPS.outdoor[1],
  museum: GROUPS.indoor[1],
  museum2: GROUPS.indoor[1],
  cafe: GROUPS.indoor[0],
  beach: SEA_GROUPS[0],
  drive: SEA_GROUPS[1],
  lunch: FOOD,
  dinner: FOOD,
};

interface Spot {
  id: string;
  name: string;
  km: string;
}
type Found = Partial<Record<RouteSearch, Spot[]>>;

const km = (m: number | null) => (m == null ? "" : m < 1000 ? `${m}m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)}km`);

/** 한 종류 찾기: 정확도순(많이 찾는 곳) → 추천 제외·분류 거르기 → 앞 8곳 중 가까운 순 */
function searchGroup(kakao: any, place: Place, g: Group, radius: number): Promise<Spot[]> {
  return new Promise((resolve) => {
    const ps = new kakao.maps.services.Places();
    const location = new kakao.maps.LatLng(place.lat, place.lng);
    const opts = { location, radius, sort: kakao.maps.services.SortBy.ACCURACY, ...(g.within ? { category_group_code: g.within } : {}) };
    const done = (data: any[], status: string) => {
      const all = (status === kakao.maps.services.Status.OK ? data : []).filter((d: any) => !CLOSED.test(d.place_name ?? "") && isRecommendable(d));
      const hit = g.filter ? all.filter((d: any) => g.filter!.test(d.category_name ?? "")) : all;
      resolve(
        dedupeSpots(hit)
          .slice(0, 8)
          .sort((a: any, b: any) => Number(a.distance ?? Infinity) - Number(b.distance ?? Infinity))
          .map((d: any) => ({ id: String(d.id), name: d.place_name, km: km(d.distance ? Number(d.distance) : null), cat: String(d.category_name ?? "") }))
          .filter((d: any) => g !== FOOD || !DRINK.test(d.cat))
          .map(({ id, name, km: k }: Spot) => ({ id, name, km: k })),
      );
    };
    if (g.code) ps.categorySearch(g.code, done, opts);
    else ps.keywordSearch(g.query, done, opts);
  });
}

export function RouteCard({ place, now, weather, sea }: { place: Place; now: Date; weather: WeatherPayload | null; sea: SeaPayload | null }) {
  const k = kst(now);
  const nowMin = k.hour * 60 + now.getMinutes();
  const plan = useMemo(() => {
    const v = weather ? todayView(weather, now) : null;
    return v ? planFromView(v, sea?.warnings?.data?.items ?? []) : null;
  }, [weather, sea, now]);
  const mode = plan?.mode ?? "outdoor";
  const sunset = sea?.sun?.data?.find((d) => d.date === k.ymd)?.sunset ?? null;
  // 이동 수단: 이 기기(localStorage)에만 저장, 서버로 보내지 않는다
  const [transport, setTransport] = useState<Transport>("car");
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장값은 화면이 뜬 뒤에 읽는다(서버 화면과 맞추기)
      setTransport(parseTransport(localStorage.getItem(TRANSPORT_KEY)));
    } catch {}
  }, []);
  const choose = (t: Transport) => {
    setTransport(t);
    try {
      localStorage.setItem(TRANSPORT_KEY, t);
    } catch {}
  };
  return (
    <RouteBody
      key={`${place.id}:${mode}:${transport}`}
      place={place}
      mode={mode}
      why={plan?.title ?? null}
      nowMin={nowMin}
      today={k.ymd}
      sunset={sunset}
      transport={transport}
      onTransport={choose}
    />
  );
}

const T_ICON: Record<Transport, typeof Car> = { car: Car, transit: Bus, walk: Footprints };
const T_NOTE: Record<Transport, string> = {
  car: "",
  transit: "이동 시간을 넉넉히 두려고 한 곳을 줄였어요. 버스 노선·시간은 지도 화면의 카카오맵 길찾기에서 확인하세요.",
  walk: "걸어갈 만한 곳으로만 골랐어요(식당·카페 1km, 명소 2km, 노을 보러 바다는 3.5km 안).",
};

function TransportPicker({ value, onChange }: { value: Transport; onChange: (t: Transport) => void }) {
  return (
    <div role="group" aria-label="이동 수단" className="mt-2 grid grid-cols-3 gap-1">
      {(Object.keys(TRANSPORT_LABEL) as Transport[]).map((t) => {
        const I = T_ICON[t];
        const on = t === value;
        return (
          <button
            key={t}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(t)}
            className={`flex min-h-11 items-center justify-center gap-1 rounded-full text-caption font-medium ${on ? "bg-bg-raised text-ink-primary shadow-card" : "text-ink-secondary"}`}
          >
            <I size={16} strokeWidth={1.75} aria-hidden /> {TRANSPORT_LABEL[t]}
          </button>
        );
      })}
    </div>
  );
}

function RouteBody({
  place,
  mode,
  why,
  nowMin,
  today,
  sunset,
  transport,
  onTransport,
}: {
  place: Place;
  mode: "outdoor" | "indoor";
  why: string | null;
  nowMin: number;
  today: string;
  sunset: string | null;
  transport: Transport;
  onTransport: (t: Transport) => void;
}) {
  // 근처 장날은 앱 장터 자료로(카카오 검색 아님)
  const market = useMemo<RouteStop["market"] | null>(() => {
    const n = splitNearby(marketsOn(today), place).near[0];
    return n ? { id: n.market.id, name: n.market.name, km: kmLabel(n.km) } : null;
  }, [today, place]);
  // 오늘 열리는 행사: 장소를 카카오로 찾아 거리를 재고, 이동 수단 범위 안인 것만(가까운 순). 결과는 메모리에만
  const ev = useEvents(true);
  const [routeEvents, setRouteEvents] = useState<RouteEvent[] | null>(null);
  const evKey = ev.data ? ongoingEvents(ev.data.events, today).map((e) => e.id).join(",") : ev.status === "error" ? "error" : "";
  useEffect(() => {
    if (!evKey) return;
    if (evKey === "error" || !KAKAO_KEY || !ev.data) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 행사 자료가 없으면 행사 없이 루트를 짠다
      setRouteEvents([]);
      return;
    }
    let alive = true;
    const list = ongoingEvents(ev.data.events, today)
      .filter((e) => e.addr)
      .slice(0, 6);
    const maxM = transport === "walk" ? 2000 : transport === "transit" ? 8000 : 40000;
    loadKakao()
      .then(async (kakao) => {
        const ps = new kakao.maps.services.Places();
        const location = new kakao.maps.LatLng(place.lat, place.lng);
        const find = (text: string) =>
          new Promise<any[]>((resolve) => ps.keywordSearch(text, (d: any[], s: string) => resolve(s === kakao.maps.services.Status.OK ? d : []), { location, size: 5 }));
        const out: RouteEvent[] = [];
        for (const e of list) {
          const venue = venueName(e.addr!);
          let hit: any = null;
          for (const q of [venue, ...addrQueries(e.addr!)]) {
            hit = pickPlace(q, await find(q));
            if (hit) break;
          }
          const m = hit?.distance ? Number(hit.distance) : null;
          if (m != null && m <= maxM) out.push({ id: e.id, title: e.title, kind: e.kind ?? null, venue, addr: e.addr, km: km(m), link: e.link, m } as RouteEvent & { m: number });
        }
        if (!alive) return;
        setRouteEvents(out.sort((a, b) => (a as RouteEvent & { m: number }).m - (b as RouteEvent & { m: number }).m));
      })
      .catch(() => alive && setRouteEvents([]));
    return () => {
      alive = false;
    };
  }, [evKey, today, place, transport, ev.data]);

  const [nonce, setNonce] = useState(0);
  const stops = useMemo(
    () => (routeEvents === null ? [] : planRoute({ nowMin, mode, market, sunset, transport, events: routeEvents, seed: `${today}:${place.id}:${nonce}` })),
    [nowMin, mode, market, sunset, transport, routeEvents, today, place.id, nonce],
  );
  const needs = [...new Set(stops.map((s) => s.search).filter((x): x is RouteSearch => !!x).map((s) => (s === "museum2" ? "museum" : s === "dinner" ? "lunch" : s)))];
  const needKey = needs.join(",");
  const [found, setFound] = useState<Found | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">(KAKAO_KEY ? "loading" : "error");

  useEffect(() => {
    if (!KAKAO_KEY || !needKey) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 검색 시작 표시
    setState("loading");
    loadKakao()
      .then(async (kakao) => {
        const keys = needKey.split(",") as RouteSearch[];
        const lists = await Promise.all(keys.map((key) => searchGroup(kakao, place, GROUP_OF[key], searchRadius(key, transport, GROUP_OF[key].radius))));
        if (!alive) return;
        const out: Found = {};
        keys.forEach((key, i) => (out[key] = lists[i]));
        setFound(out);
        setState("ok");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [needKey, place, transport]);

  // 칸마다 아직 안 쓴 곳 하나(점심·저녁, 두 실내 명소가 겹치지 않게). 가까운 앞쪽 3곳 중에서 날짜·"다른 루트"에 따라 돌려 고른다
  const picks = useMemo(() => {
    const used = new Set<string>();
    const rnd = seededRandom(`${today}:${place.id}:${nonce}:pick`);
    return stops.map((s) => {
      if (!s.search || !found) return null;
      const list = (found[s.search === "museum2" ? "museum" : s.search === "dinner" ? "lunch" : s.search] ?? []).filter((x) => !used.has(x.id));
      const p = list.length ? list[Math.floor(rnd() * Math.min(3, list.length))] : null;
      if (p) used.add(p.id);
      return p;
    });
  }, [stops, found, today, place.id, nonce]);

  const more = useMore(stops, 4);
  if (routeEvents === null) {
    return (
      <section aria-labelledby="route-title" className="rounded-r16 bg-warn-soft px-3 py-3">
        <h3 id="route-title" className="flex items-center gap-1.5 text-body font-semibold">
          <RouteIcon size={18} strokeWidth={1.75} className="text-citrus-ink" aria-hidden /> 오늘의 추천 루트
        </h3>
        <p role="status" className="mt-2 flex items-center gap-2 text-caption text-ink-secondary">
          <SpinRing size={14} /> 오늘 열리는 행사와 근처 장소로 루트 짜는 중…
        </p>
      </section>
    );
  }
  if (!stops.length) {
    return (
      <section aria-labelledby="route-title" className="rounded-r16 bg-warn-soft px-3 py-3">
        <h3 id="route-title" className="flex items-center gap-1.5 text-body font-semibold">
          <RouteIcon size={18} strokeWidth={1.75} className="text-citrus-ink" aria-hidden /> 오늘의 추천 루트
        </h3>
        <TransportPicker value={transport} onChange={onTransport} />
        <p className="mt-1 text-caption text-ink-secondary">오늘 일정은 끝났어요. 내일 아침에 새 루트를 만들어 드려요.</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="route-title" className="rounded-r16 bg-warn-soft px-3 pt-3 pb-1">
      <div className="flex items-center justify-between gap-2">
        <h3 id="route-title" className="flex items-center gap-1.5 text-body font-semibold">
          <RouteIcon size={18} strokeWidth={1.75} className="text-citrus-ink" aria-hidden /> 오늘의 추천 루트
        </h3>
        <span className="flex items-center gap-1">
          {why && <Chip tone={mode === "outdoor" ? "ok" : "sea"}>{why}</Chip>}
          {KAKAO_KEY && <RefreshButton label="다른 루트 보기" busy={state === "loading"} onClick={() => setNonce((n) => n + 1)} className="-mr-2" />}
        </span>
      </div>
      <TransportPicker value={transport} onChange={onTransport} />
      {T_NOTE[transport] && <p className="mt-1 text-caption text-ink-secondary">{T_NOTE[transport]}</p>}
      <ol className="mt-1">
        {more.shown.map((s, i) => {
          const p = picks[i];
          return (
            <li key={s.time + s.title} className="relative flex gap-3 border-l-2 border-gold py-1.5 pl-3">
              <span className="w-11 shrink-0 font-num text-caption font-semibold text-ink-primary">{s.time}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-caption text-ink-secondary">{s.title}</span>
                {s.event ? (
                  <Link href={placeHref(s.event.venue, { addr: s.event.addr, near: place.id })} className="flex min-h-11 min-w-0 flex-col justify-center">
                    <span className="flex items-center gap-1 text-body font-medium">
                      <PartyPopper size={16} strokeWidth={1.75} className="shrink-0 text-citrus-ink" aria-hidden />
                      <span className="truncate">{s.event.title}</span>
                    </span>
                    <span className="truncate pl-5 font-num text-caption text-ink-secondary">
                      {s.event.venue} · {s.event.km}
                    </span>
                  </Link>
                ) : s.market ? (
                  <Link href={`/market/${s.market.id}`} className="flex min-h-11 items-center gap-1 text-body font-medium">
                    <Store size={16} strokeWidth={1.75} className="shrink-0 text-citrus-ink" aria-hidden />
                    <span className="truncate">{s.market.name}</span>
                    {s.market.km && <span className="shrink-0 font-num text-caption font-normal text-ink-secondary">{s.market.km}</span>}
                  </Link>
                ) : state === "loading" ? (
                  <span className="flex min-h-11 items-center gap-2 text-caption text-ink-secondary">
                    <SpinRing size={14} /> 근처에서 찾는 중…
                  </span>
                ) : p ? (
                  <Link href={placeHref(p.name, { near: place.id })} className="flex min-h-11 items-center gap-1 text-body font-medium">
                    <MapPin size={16} strokeWidth={1.75} className="shrink-0 text-citrus-ink" aria-hidden />
                    <span className="truncate">{p.name}</span>
                    {p.km && <span className="shrink-0 font-num text-caption font-normal text-ink-secondary">{p.km}</span>}
                  </Link>
                ) : (
                  <Link href={`/search?q=${encodeURIComponent(s.title.replace(/\(.*\)/, "").trim())}`} className="flex min-h-11 items-center text-caption font-medium text-sea">
                    {state === "error" ? "장소를 못 불러왔어요 · 검색으로 찾기" : "근처에서 못 찾았어요 · 검색으로 찾기"}
                  </Link>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <CardFooter className="mt-0.5">
        <MoreButton open={more.open} hidden={more.hidden} onToggle={more.toggle} unit="곳" />
        <SourceNote>
          AI가 지어낸 곳이 아니라, {place.name} 근처에서 오늘 열리는 행사·장날을 먼저 넣고, 날씨({mode === "outdoor" ? "야외" : "실내"} 추천)·이동 수단({TRANSPORT_LABEL[transport]}, 이 기기에만 저장)·일몰 시각에 맞는 후보를 날마다 다르게 섞어 시간표를 짜요. 장소는 카카오 장소 검색(많이 찾는 곳 중 가까운 곳, 저장하지 않음)으로 채우고, 새로고침 버튼을 누르면 다른 조합을 보여 줘요. 시간은
          대략이에요. 영업시간은 지도 화면의 카카오맵에서 확인하세요.
        </SourceNote>
      </CardFooter>
    </section>
  );
}
