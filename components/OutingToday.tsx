"use client";
// 오늘 가기 좋은 곳: 오늘 날씨·바람·특보로 야외/실내를 추천하고, 고른 동네 근처 장소를 카카오에서 그때그때 찾아 보여 준다.
// 카카오 응답(장소 이름·주소·좌표·ID)은 이 화면의 메모리에만 두고 저장·캐시하지 않는다. 내 위치(GPS)는 쓰지 않고 고른 동네 기준.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { PlacePhoto, PhotoCredit } from "./PlacePhoto";
import { CardFooter, MoreButton, useMore } from "./MoreButton";
import { useEffect, useMemo, useState } from "react";
import { Coffee, ExternalLink, Landmark, Mountain, MapPin, Palette, Route, Trees, Waves } from "lucide-react";
import { isRecommendable } from "@/lib/spots";
import Link from "next/link";
import { placeHref } from "@/lib/placeLink";
import { planFromView, type PlanMode } from "@/lib/outing";
import { todayView } from "@/lib/weather/dayView";
import type { Place } from "@/lib/locations";
import type { WeatherPayload } from "@/lib/weather/types";
import type { SeaPayload } from "@/lib/sea/types";
import { Card, Chip, DemoChip, LoadingBlock, RefreshButton, SpinRing } from "./ui";
import { KAKAO_KEY, loadKakao } from "./kakao/loadKakao";
import { SourceNote } from "./SourceNote";

export interface Group {
  key: string;
  label: string;
  icon: typeof Mountain;
  /** 카카오 카테고리 코드(AT4 관광명소, CE7 카페, CT1 문화시설). 없으면 query로 키워드 검색 */
  code?: string;
  query?: string;
  radius: number;
  /** category_name으로 거르기. 거른 결과가 없으면 거르기 전 목록을 쓴다(keepAll이 아니면 빈 목록) */
  filter?: RegExp;
  keepAll?: boolean;
  /** 키워드 검색을 이 카테고리 안으로 좁힌다. "오름"만 치면 도심에서는 오름약국·오름치과가 먼저 나와 진짜 오름이 밀려난다 */
  within?: string;
  /** 결과가 없으면 대신 찾을 카테고리(AT4 관광명소)와 안내 문구 */
  fallback?: { code: string; radius: number; note: string };
}

export const GROUPS: Record<PlanMode, Group[]> = {
  outdoor: [
    {
      key: "oreum",
      label: "오름",
      icon: Mountain,
      query: "오름",
      within: "AT4",
      radius: 15000,
      filter: /오름/,
      fallback: { code: "AT4", radius: 10000, note: "근처에서 오름을 찾지 못해 관광명소(산책로·공원 포함)를 대신 보여 드려요." },
    },
    { key: "sight", label: "관광명소", icon: Trees, code: "AT4", radius: 10000 },
  ],
  indoor: [
    // 카페 분류(음식점 > 카페)만: 키즈카페·만화카페는 '가정,생활' 분류라 여기서 한 번 더 걸러진다
    { key: "cafe", label: "카페", icon: Coffee, code: "CE7", radius: 3000, filter: /^음식점 > 카페/ },
    { key: "museum", label: "박물관·전시", icon: Landmark, code: "CT1", radius: 15000, filter: /박물관|미술관|전시|기념관|과학관|갤러리|아쿠아리움/, keepAll: true },
  ],
};

/** 오늘 바다 카드: 근처 해변(해수욕장)과 해안도로(드라이브코스) */
export const SEA_GROUPS: Group[] = [
  { key: "beach", label: "해변", icon: Waves, query: "해수욕장", within: "AT4", radius: 20000, filter: /해수욕장,해변/ },
  { key: "coast", label: "해안도로", icon: Route, query: "해안도로", within: "AT4", radius: 20000, filter: /드라이브코스/ },
];

/** 사진이 없을 때 보일 기본 그림: 카카오 분류 이름으로 고르고, 모르면 묶음(오름·관광명소·카페·박물관) 그림 */
function iconFor(kind: string, fallback: Group["icon"]): Group["icon"] {
  if (/오름|산$|봉$/.test(kind)) return Mountain;
  if (/카페|커피|디저트|베이커리|제과/.test(kind)) return Coffee;
  if (/미술관|갤러리|전시/.test(kind)) return Palette;
  if (/박물관|기념관|과학관|문학관|도서관/.test(kind)) return Landmark;
  if (/드라이브/.test(kind)) return Route;
  if (/해수욕|해변|해안|온천|폭포|아쿠아리움/.test(kind)) return Waves;
  if (/공원|숲|수목원|휴양림|둘레길|산책/.test(kind)) return Trees;
  return fallback;
}

interface Spot {
  id: string;
  name: string;
  kind: string;
  distance: number | null;
  url: string;
}

type Search = { kind: "idle" } | { kind: "loading" } | { kind: "error" } | { kind: "ok"; spots: Spot[]; note?: string };

/** 문 닫은 곳("남짓은오름 (폐쇄)")은 빼고 보여 준다 */
export const CLOSED = /\(폐쇄\)|폐업/;

function km(m: number | null) {
  if (m == null) return "";
  return m < 1000 ? `${m}m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)}km`;
}

/** 같은 가게가 이름만 조금 다르게 두 번 나오는 경우(예: "빽다방 탐라도서관8"과 "빽다방 탐라도서관점")를 하나로:
 *  상호의 첫 낱말이 같고 50m 안에 있으면 같은 곳으로 본다. */
export function dedupeSpots<T extends { place_name: string; x: string; y: string }>(list: T[]): T[] {
  const out: T[] = [];
  for (const d of list) {
    const brand = d.place_name.split(/\s+/)[0];
    const dup = out.some((o) => {
      if (o.place_name.split(/\s+/)[0] !== brand) return false;
      const dy = (Number(o.y) - Number(d.y)) * 111_000;
      const dx = (Number(o.x) - Number(d.x)) * 111_000 * Math.cos((Number(d.y) * Math.PI) / 180);
      return Math.hypot(dx, dy) < 50;
    });
    if (!dup) out.push(d);
  }
  return out;
}

function useNearby(place: Place, group: Group): Search & { retry: () => void } {
  const [state, setState] = useState<Search>({ kind: "idle" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!KAKAO_KEY) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 검색 시작 표시
    setState({ kind: "loading" });
    loadKakao()
      .then((kakao) => {
        const places = new kakao.maps.services.Places();
        const location = new kakao.maps.LatLng(place.lat, place.lng);
        // 정확도순: 카카오가 검색어·인기 등을 함께 보고 매긴 순서라, 거리순보다 사람들이 많이 찾는(후기가 쌓인) 곳이 앞에 온다.
        // 카카오 API는 후기 수를 주지 않아 후기 수로 직접 거를 수는 없다
        const opts = { location, radius: group.radius, sort: kakao.maps.services.SortBy.ACCURACY, ...(group.within ? { category_group_code: group.within } : {}) };
        const show = (list: any[], note?: string) =>
          setState({
            kind: "ok",
            note,
            // 정확도순 앞 8곳(많이 찾는 곳)만 남기고, 그 안에서는 가까운 순으로 보여 준다
            spots: list
              .slice(0, 8)
              .sort((x, y) => Number(x.distance ?? Infinity) - Number(y.distance ?? Infinity))
              .slice(0, 5)
              .map((d) => ({
              id: String(d.id),
              name: d.place_name,
              kind: String(d.category_name ?? "").split(" > ").at(-1) ?? "",
              distance: d.distance ? Number(d.distance) : null,
              url: d.place_url || `https://map.kakao.com/link/search/${encodeURIComponent(d.place_name)}`,
            })),
          });
        const done = (data: any[], status: string) => {
          if (!alive) return;
          if (status === kakao.maps.services.Status.ERROR) return setState({ kind: "error" });
          const all: any[] = (status === kakao.maps.services.Status.OK ? data : []).filter((d) => !CLOSED.test(d.place_name ?? "") && isRecommendable(d));
          const hit = group.filter ? all.filter((d) => group.filter!.test(d.category_name ?? "")) : all;
          const list = dedupeSpots(hit.length || !group.keepAll ? hit : all);
          if (list.length || !group.fallback) return show(list);
          // 오름이 없으면 관광명소로 대신 찾는다
          const fb = group.fallback;
          places.categorySearch(
            fb.code,
            (d2: any[], s2: string) => {
              if (!alive) return;
              if (s2 === kakao.maps.services.Status.ERROR) return setState({ kind: "error" });
              const l2 = dedupeSpots((s2 === kakao.maps.services.Status.OK ? d2 : []).filter((d) => !CLOSED.test(d.place_name ?? "") && isRecommendable(d)));
              show(l2, l2.length ? fb.note : undefined);
            },
            { location, radius: fb.radius, sort: kakao.maps.services.SortBy.ACCURACY },
          );
        };
        if (group.code) places.categorySearch(group.code, done, opts);
        else places.keywordSearch(group.query, done, opts);
      })
      .catch(() => alive && setState({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [place.id, place.lat, place.lng, group, nonce]);
  return { ...state, retry: () => setNonce((n) => n + 1) };
}

export function OutingToday({
  place,
  weather,
  sea,
  now,
}: {
  place: Place;
  weather: { status: string; data: WeatherPayload | null };
  sea: { data: SeaPayload | null };
  now: Date | null;
}) {
  const [picked, setPicked] = useState<PlanMode | null>(null);

  const plan = useMemo(() => {
    const w = weather.data;
    if (!w || !now) return null;
    // 홈·주간·물어보기 공통 "하루 보기"(오늘 = 지금 하늘 + 지금부터 자정까지)
    const v = todayView(w, now);
    if (!v) return null;
    return planFromView(v, sea.data?.warnings?.data?.items ?? []);
  }, [weather.data, sea.data, now]);

  const mode: PlanMode = picked ?? plan?.mode ?? "outdoor";

  if (weather.status === "loading") return <LoadingBlock label="오늘 가기 좋은 곳 고르는 중…" className="h-[148px] rounded-r20" />;

  const pickMode = (m: PlanMode) => {
    setPicked(m);
  };

  return (
    <Card className="px-4 py-4" aria-labelledby="outing-today-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="outing-today-title" className="flex items-center gap-2 text-heading">
          <MapPin size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘 가기 좋은 곳
        </h2>
        <span className="flex items-center gap-1">
          {plan && <Chip tone={plan.mode === "outdoor" ? "ok" : "sea"}>{plan.title}</Chip>}
        </span>
      </div>

      {plan ? (
        <div className="mt-2">
          <p className="text-body">{plan.tip}</p>
          <p className="mt-0.5 font-num text-caption text-ink-secondary">
            {plan.reason} · 기상청
            {weather.data?.mode === "demo" && <span className="ml-1 align-middle"><DemoChip /></span>}
          </p>
          {plan.seaNote && <p className="mt-1 text-caption text-warn">{plan.seaNote}</p>}
        </div>
      ) : (
        <p className="mt-2 text-caption text-ink-secondary">날씨를 받지 못해 오늘 추천은 정하지 못했어요. 가고 싶은 쪽을 골라 보세요.</p>
      )}

      <div className="mt-3 flex gap-2" role="group" aria-label="야외 또는 실내">
        {(["outdoor", "indoor"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => pickMode(m)}
            className={`h-11 flex-1 rounded-full text-body font-medium ${mode === m ? "bg-deep text-on-deep" : "border border-line bg-bg-raised text-ink-primary"}`}
          >
            {m === "outdoor" ? "야외" : "실내"}
            {plan?.mode === m && <span className="ml-1 text-caption opacity-80">추천</span>}
          </button>
        ))}
      </div>
      <NearbySpots key={mode} place={place} mode={mode} />
    </Card>
  );
}

/** 근처 장소 목록(카카오, 실시간·저장 안 함). 홈 "오늘 가기 좋은 곳"과 물어보기 답이 함께 쓴다 */
export function NearbySpots({ place, mode, note, groups: own }: { place: Place; mode?: PlanMode; note?: string; groups?: Group[] }) {
  const groups = own ?? GROUPS[mode ?? "outdoor"];
  const [groupIdx, setGroupIdx] = useState(0);
  const group = groups[Math.min(groupIdx, groups.length - 1)];
  const search = useNearby(place, group);
  // 기본은 앞 3곳만(간략히)
  const more = useMore(search.kind === "ok" ? search.spots : [], 3);
  return (
    <>
      <div className="mt-2 flex items-center gap-2" role="group" aria-label="장소 종류">
        {groups.map((g, i) => {
          const I = g.icon;
          const on = g.key === group.key;
          return (
            <button
              key={g.key}
              type="button"
              aria-pressed={on}
              onClick={() => setGroupIdx(i)}
              className={`inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-caption font-medium ${on ? "bg-sea-soft text-sea" : "bg-bg-sunken text-ink-secondary"}`}
            >
              <I size={16} strokeWidth={1.75} aria-hidden /> {g.label}
            </button>
          );
        })}
        {KAKAO_KEY && <RefreshButton label={`근처 ${group.label} 목록`} busy={search.kind === "loading"} onClick={search.retry} className="ml-auto" />}
      </div>

      <div className="mt-2">
        {!KAKAO_KEY ? (
          <p className="py-2 text-caption text-ink-secondary">근처 장소 목록은 지도 준비가 끝나면 보여 드려요.</p>
        ) : search.kind === "loading" || search.kind === "idle" ? (
          <p role="status" className="flex items-center gap-2 py-3 text-caption text-ink-secondary">
            <SpinRing size={16} /> {place.name} 근처 {group.label} 찾는 중…
          </p>
        ) : search.kind === "error" ? (
          <div className="py-2">
            <p role="alert" className="text-caption text-ink-secondary">장소를 불러오지 못했어요.</p>
            <button type="button" onClick={search.retry} className="inline-flex min-h-11 items-center text-caption font-medium text-sea">
              다시 시도
            </button>
          </div>
        ) : search.spots.length === 0 ? (
          <p className="py-2 text-caption text-ink-secondary">{place.name} 근처 {km(group.radius)} 안에서 {group.label}을(를) 찾지 못했어요.</p>
        ) : (
          <>
          {search.note && <p className="pt-1 text-caption text-ink-secondary">{search.note}</p>}
          <ul className="divide-y divide-line">
            {more.shown.map((s) => (
              <li key={s.id}>
                <Link href={placeHref(s.name, { near: place.id })} className="flex min-h-11 items-center gap-3 py-2">
                  <PlacePhoto name={s.name} size={48} icon={iconFor(s.kind, group.icon)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium">{s.name}</span>
                    <span className="block truncate text-caption text-ink-secondary">{s.kind}</span>
                  </span>
                  <span className="shrink-0 font-num text-caption text-ink-secondary">{km(s.distance)}</span>
                  <MapPin size={16} strokeWidth={1.75} className="shrink-0 text-ink-tertiary" aria-hidden />
                  <span className="sr-only">지도 보기</span>
                </Link>
              </li>
            ))}
          </ul>
          </>
        )}
      </div>
      <CardFooter className="mt-1">
        <MoreButton open={more.open} hidden={more.hidden} onToggle={more.toggle} unit="곳" />
        <SourceNote>
          {place.name} 근처 카카오 장소 검색 결과예요(카카오 정확도순으로 많이 찾는 곳을 고른 뒤 가까운 순, 키즈카페·다방 등은 빼요. 저장하지 않아요). {note ?? "날씨 판단은 앱 기준 참고예요."}
          <PhotoCredit />
        </SourceNote>
      </CardFooter>
    </>
  );
}
