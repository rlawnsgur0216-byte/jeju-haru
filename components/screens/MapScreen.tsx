"use client";
// 클린하우스 지도(오늘 화면 "오늘 배출"의 "클린하우스 위치"에서 들어오는 하위 화면, 탭바에는 없음). 카카오 지도 JavaScript SDK로 사용자가 열 때마다 실시간 검색한다.
// 카카오 응답(좌표·주소·장소 ID)은 이 화면의 메모리(React state)에만 두고
// 파일·localStorage·서버 어디에도 저장하거나 캐시하지 않는다.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Info, MapPin, Navigation, Trash2, Recycle } from "lucide-react";
import { kst } from "@/lib/date";
import { wasteForDate, disposalNow } from "@/lib/waste";
import { usePlace } from "../PlaceProvider";
import { useStay } from "../useStay";
import { placeById } from "@/lib/locations";
import { Chip, IconTile, LoadingBlock, Notice, RefreshButton, SpinRing } from "../ui";
import { PlacePicker } from "../PlacePicker";
import { BackLink } from "../BackLink";
import { useNow } from "../hooks";
import { KAKAO_KEY, loadKakao } from "../kakao/loadKakao";
import { dedupeSpotsByPlace, shortAddr } from "@/lib/spots";

const RADIUS = 500;
// 500m 안에 카카오 지도 등록 클린하우스가 없으면 차례로 넓혀 찾는다(카카오 데이터가 빈 동네 대비)
const RADII = [RADIUS, 1000, 2000];

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Spot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  distance: number; // m
  kind: "cleanhouse" | "center";
  /** 이름이 같은 곳(노형동재활용도움센터가 여러 곳)을 구분하는 짧은 주소. 카카오 응답을 그때그때 보여 주기만 하고 저장하지 않는다 */
  addr: string;
}


type GeoState = "idle" | "asking" | "granted" | "denied";

function pinHtml(selected: boolean, kind: Spot["kind"]) {
  const size = selected ? 44 : 32;
  const bg = selected ? "#FF7B25" : "#2E383F";
  const icon =
    kind === "center"
      ? '<path d="M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.785 1.785 0 0 1-.004-1.784L7.196 9.5"/><path d="M11 19h8.203a1.83 1.83 0 0 0 1.556-.89 1.784 1.784 0 0 0 0-1.775l-1.226-2.12"/><path d="m14 16-3 3 3 3"/><path d="M8.293 13.596 7.196 9.5 3.1 10.598"/><path d="m9.344 5.811 1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.784 1.784 0 0 1 1.546.888l3.943 6.843"/><path d="m13.378 9.633 4.096 1.098 1.097-4.096"/>'
      : '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>';
  return `<div style="width:${size}px;height:${size}px;border-radius:999px;background:${bg};border:2px solid #FAF7F0;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(46,56,63,.2);transform:translateY(-50%)"><svg width="${selected ? 22 : 16}" height="${selected ? 22 : 16}" viewBox="0 0 24 24" fill="none" stroke="#FAF7F0" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></div>`;
}

export function MapScreen() {
  const { place: picked } = usePlace();
  // 숙소 동네를 정해 두면 그 동네 기준으로 연다. 화면에서 '고른 동네로 보기'를 누르면 고른 동네로 바꾼다.
  const { stay } = useStay();
  const homePlace = placeById(stay.home);
  const [usePicked, setUsePicked] = useState(false);
  const place = homePlace && !usePicked ? homePlace : picked;
  const isHome = !!homePlace && place.id === homePlace.id;
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const overlays = useRef<any[]>([]);
  const [geo, setGeo] = useState<GeoState>("idle");
  const [center, setCenter] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0); // 새로고침 버튼으로 다시 찾기
  const [radius, setRadius] = useState(RADIUS); // 실제로 찾은 반경
  // 아래 시트 접기: 접으면 손잡이와 제목만 남기고 아래로 내려 지도를 넓게 본다.
  const [collapsed, setCollapsed] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const [bodyH, setBodyH] = useState(0);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBodyH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 날짜는 화면이 열린 뒤 휴대폰 시각으로만 계산한다(서버가 만든 HTML의 날짜와 어긋나 화면이 다시 그려지는 것 방지).
  const now = useNow();
  const today = now ? kst(now).ymd : null;
  const waste = now ? wasteForDate(disposalNow(now).date) : null;
  const okVarying = waste ? waste.allowed.filter((i) => waste.rule?.schedule[i.id] !== "daily").map((i) => i.chip) : [];
  const todayLine = !waste ? "" : okVarying.length ? `오늘 ${[...new Set(okVarying)].join("·")} 가능` : "오늘은 매일 품목만";

  // 기준 위치: 위치 동의 전에는 고른 동네 대표 지점
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 동네가 바뀌면 기준점 갱신
    if (geo !== "granted") setCenter({ lat: place.lat, lng: place.lng, label: place.name });
  }, [place, geo]);

  const askLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGeo("denied");
      return;
    }
    setGeo("asking");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo("granted");
        setCenter({ lat: p.coords.latitude, lng: p.coords.longitude, label: "내 위치" });
      },
      () => setGeo("denied"),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  // 지도 만들기 + 검색
  useEffect(() => {
    if (!KAKAO_KEY || !center || !mapEl.current) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 검색 시작
    setLoading(true);
    setError(null);
    loadKakao()
      .then((kakao) => {
        if (!alive) return;
        const pos = new kakao.maps.LatLng(center.lat, center.lng);
        if (!mapRef.current) mapRef.current = new kakao.maps.Map(mapEl.current, { center: pos, level: 4 });
        else mapRef.current.setCenter(pos);
        const places = new kakao.maps.services.Places();
        const search = (kw: string, kind: Spot["kind"], r: number) =>
          new Promise<Spot[]>((resolve) =>
            places.keywordSearch(
              kw,
              (data: any[], status: string) => {
                if (status !== kakao.maps.services.Status.OK) return resolve([]);
                resolve(
                  data.map((d) => ({ id: d.id, name: d.place_name, lat: Number(d.y), lng: Number(d.x), distance: Number(d.distance), kind, addr: shortAddr(d.road_address_name, d.address_name) })),
                );
              },
              { location: pos, radius: r, sort: kakao.maps.services.SortBy.DISTANCE },
            ),
          );
        const findAt = async (r: number): Promise<Spot[]> => {
          const [a, b] = await Promise.all([search("클린하우스", "cleanhouse", r), search("재활용도움센터", "center", r)]);
          return dedupeSpotsByPlace([...a, ...b].sort((x, y) => x.distance - y.distance));
        };
        return (async () => {
          let merged: Spot[] = [];
          let used = RADIUS;
          for (const r of RADII) {
            used = r;
            merged = await findAt(r);
            if (merged.length || !alive) break;
          }
          return { merged, used };
        })().then(({ merged, used }) => {
          if (!alive) return;
          setRadius(used);
          // 못 찾았으면 찾아본 반경만큼 보여 준다(카카오 지도 확대 수준: 4≈500m, 5≈1km, 6≈2km). 찾았으면 아래 효과가 핀에 맞춘다.
          if (!merged.length) mapRef.current?.setLevel(used >= 2000 ? 6 : used >= 1000 ? 5 : 4);
          setSpots(merged);
          setSelected(merged[0]?.id ?? null);
          setLoading(false);
        });
      })
      .catch(() => {
        if (!alive) return;
        setError("카카오 지도를 불러오지 못했어요. 인터넷 연결이나 지도 키의 도메인 등록을 확인해 주세요.");
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [center, nonce]);

  // 찾은 핀과 내 위치가 모두 보이게 맞추기(위 제목과 아래 목록에 가리지 않도록 실제 높이를 재서 여백으로 준다)
  useEffect(() => {
    const kakao = window.kakao;
    if (!kakao?.maps || !mapRef.current || !center || !spots?.length) return;
    const raf = requestAnimationFrame(() => {
      const h = mapEl.current?.clientHeight ?? window.innerHeight;
      const top = (headerRef.current?.getBoundingClientRect().bottom ?? 100) + 24;
      const bottom = h - (sheetRef.current?.getBoundingClientRect().top ?? h / 2) + 40;
      const bounds = new kakao.maps.LatLngBounds();
      bounds.extend(new kakao.maps.LatLng(center.lat, center.lng));
      for (const p of spots) bounds.extend(new kakao.maps.LatLng(p.lat, p.lng));
      mapRef.current.setBounds(bounds, top, 40, Math.max(bottom, 40), 40);
    });
    return () => cancelAnimationFrame(raf);
  }, [spots, center]);

  // 고른 장소의 핀을 위 제목과 아래 목록 사이, 실제로 보이는 지도의 가운데로 옮긴다(화면 한가운데는 목록에 가려진다)
  const panToVisible = (s: Spot) => {
    const kakao = window.kakao;
    const map = mapRef.current;
    if (!kakao?.maps || !map) return;
    const h = mapEl.current?.clientHeight ?? window.innerHeight;
    const top = headerRef.current?.getBoundingClientRect().bottom ?? 0;
    const bottom = sheetRef.current?.getBoundingClientRect().top ?? h;
    const proj = map.getProjection();
    const pin = proj.containerPointFromCoords(new kakao.maps.LatLng(s.lat, s.lng));
    map.panTo(proj.coordsFromContainerPoint(new kakao.maps.Point(pin.x, pin.y + h / 2 - (top + bottom) / 2)));
  };

  // 핀 그리기
  useEffect(() => {
    const kakao = window.kakao;
    if (!kakao?.maps || !mapRef.current || !center) return;
    overlays.current.forEach((o) => o.setMap(null));
    overlays.current = [];
    const me = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(center.lat, center.lng),
      content:
        '<div style="width:56px;height:56px;border-radius:999px;background:rgba(22,91,101,.16);display:flex;align-items:center;justify-content:center"><div style="width:14px;height:14px;border-radius:999px;background:#165B65;border:2px solid #FAF7F0"></div></div>',
      zIndex: 1,
    });
    me.setMap(mapRef.current);
    overlays.current.push(me);
    for (const s of spots ?? []) {
      const el = document.createElement("button");
      el.type = "button";
      el.dataset.pin = "";
      el.setAttribute("aria-label", `${s.name}${s.addr ? ` (${s.addr})` : ""}, ${s.distance}미터`);
      // 보이는 핀은 32px이어도 누르는 영역은 44px 이상(바깥 여백으로 넓힘, 가운데 기준이라 위치는 그대로)
      el.style.cssText = `background:none;border:0;padding:${s.id === selected ? 0 : 6}px;cursor:pointer`;
      el.innerHTML = pinHtml(s.id === selected, s.kind);
      el.onclick = () => setSelected(s.id);
      const o = new kakao.maps.CustomOverlay({ position: new kakao.maps.LatLng(s.lat, s.lng), content: el, zIndex: s.id === selected ? 3 : 2 });
      o.setMap(mapRef.current);
      overlays.current.push(o);
    }
  }, [spots, selected, center]);

  const sel = spots?.find((s) => s.id === selected) ?? null;
  const walk = (m: number) => Math.max(1, Math.round(m / 67)); // 분속 약 67m(시속 4km) 가정

  return (
    <main id="main" className="relative h-dvh overflow-hidden">
      {/* 지도 영역 */}
      <div ref={mapEl} data-kakao-map className="absolute inset-0 bg-sea-soft" aria-label="클린하우스 지도" role="region">
        {!KAKAO_KEY && (
          <div className="flex h-full items-start justify-center px-8 pt-40 text-center">
            <div>
              <MapPin size={32} strokeWidth={1.75} className="mx-auto text-sea" aria-hidden />
              <p className="mt-2 text-body font-medium">지도를 아직 준비 중이에요</p>
              <p className="mt-1 text-caption text-ink-secondary">오늘 낼 수 있는 품목은 '오늘' 화면에서 볼 수 있어요.</p>
              {process.env.NODE_ENV === "development" && <p className="mt-1 text-caption text-ink-secondary">개발 안내: docs/SETUP.md 3번을 마치고 .env에 카카오 키를 넣으세요.</p>}
            </div>
          </div>
        )}
      </div>
      {KAKAO_KEY && loading && (
        <div className="pointer-events-none absolute inset-x-0 top-[30%] z-10 flex justify-center">
          <span role="status" className="inline-flex items-center gap-2 rounded-full bg-bg-raised px-4 py-2 text-caption text-ink-secondary shadow-sm">
            <SpinRing size={16} /> 지도 불러오는 중…
          </span>
        </div>
      )}

      {/* 위쪽 검색 알약 */}
      <div ref={headerRef} className="absolute inset-x-0 top-0 z-10 px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
        <div className="flex items-center gap-2 rounded-full bg-bg-raised py-2 pr-2 pl-1 shadow-float">
          <BackLink fallback="/" label="오늘 화면으로 돌아가기" iconOnly />
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium">{geo === "granted" ? "내 위치" : `${isHome ? "숙소 동네 · " : ""}${place.name} 기준`}</p>
            <p className="text-caption text-ink-secondary">{radius > RADIUS ? `반경을 넓혀서 찾았어요 · 500m 안에 없어 ${radius / 1000}km까지` : `클린하우스 반경 ${RADIUS}m`}</p>
          </div>
          <button
            type="button"
            onClick={askLocation}
            aria-label="내 위치로 찾기"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-sea-soft text-sea"
          >
            {geo === "asking" ? <SpinRing size={20} /> : <Navigation size={20} strokeWidth={1.75} aria-hidden />}
          </button>
        </div>
        {homePlace && homePlace.id !== picked.id && geo !== "granted" && (
          <button type="button" onClick={() => setUsePicked((v) => !v)} className="mt-2 inline-flex min-h-11 items-center rounded-full bg-bg-raised px-4 text-caption font-medium text-sea shadow-float">
            {usePicked ? `숙소 동네(${homePlace.name})로 보기` : `고른 동네(${picked.name})로 보기`}
          </button>
        )}
        {geo === "denied" && (
          <div className="mt-2">
            <Notice>위치 사용이 허용되지 않았어요. 고른 동네({place.name}) 기준으로 찾을게요.</Notice>
          </div>
        )}
      </div>

      {/* 아래 시트 */}
      <section
        ref={sheetRef}
        aria-labelledby="sheet-title"
        className="absolute inset-x-0 bottom-0 z-10 rounded-t-r28 bg-bg-raised px-4 shadow-float transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{
          paddingBottom: "calc(84px + env(safe-area-inset-bottom) + 12px)",
          transform: collapsed ? `translateY(${bodyH}px)` : undefined,
        }}
      >
        {/* 손잡이: 터치로 접고 펴기(키보드·화면 읽기는 오른쪽 화살표 버튼) */}
        <div onClick={() => setCollapsed((v) => !v)} aria-hidden className="flex h-11 w-full cursor-pointer items-center justify-center">
          <span className="h-1 w-10 rounded-full bg-line" />
        </div>
        <div className="-mt-1 flex items-center justify-between gap-2 px-1">
          <h2 id="sheet-title" className="text-heading">가까운 클린하우스</h2>
          <span className="flex items-center gap-1">
            {spots && <Chip tone="sea">{spots.length}곳</Chip>}
            {KAKAO_KEY && <RefreshButton label="가까운 클린하우스" busy={loading} onClick={() => setNonce((n) => n + 1)} />}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-expanded={!collapsed}
              aria-controls="sheet-body"
              aria-label={collapsed ? "클린하우스 목록 펼치기" : "클린하우스 목록 접기"}
              className="flex h-11 w-11 items-center justify-center rounded-full text-ink-secondary"
            >
              {collapsed ? <ChevronUp size={20} strokeWidth={1.75} aria-hidden /> : <ChevronDown size={20} strokeWidth={1.75} aria-hidden />}
            </button>
          </span>
        </div>

        <div id="sheet-body" ref={bodyRef} inert={collapsed} aria-hidden={collapsed || undefined}>

        {!KAKAO_KEY ? (
          <div className="py-4 text-center">
            <p className="text-body text-ink-primary">지도 키가 연결되면 가까운 곳을 거리순으로 보여 드려요.</p>
            <p className="mt-1 text-caption text-ink-secondary">그동안 동네를 바꿔 두면 그 동네 기준으로 찾아요.</p>
            <div className="mt-3 flex justify-center"><PlacePicker /></div>
          </div>
        ) : error ? (
          <p role="alert" className="py-6 text-center text-body text-risk">{error}</p>
        ) : loading || !spots ? (
  <div className="space-y-2 py-3" aria-busy="true">
            <LoadingBlock label="가까운 클린하우스 찾는 중…" className="h-14 rounded-r16" />
            {[0, 1].map((i) => <div key={i} className="skeleton h-14 rounded-r16" />)}
          </div>
        ) : spots.length === 0 ? (
          <div className="py-5 text-center">
            <p className="text-body font-medium">이 지역은 데이터가 부족해요</p>
            <p className="mt-1 text-caption text-ink-secondary">반경 {RADII.at(-1)! / 1000}km 안에서 카카오 지도에 등록된 클린하우스·재활용도움센터를 찾지 못했어요. 카카오 지도에 등록되지 않았을 수 있으니 동네 클린하우스 안내판을 확인해 주세요. 동네를 바꾸거나 내 위치로 다시 찾아보세요.</p>
          </div>
        ) : (
          <ul className="mt-2 max-h-[208px] space-y-1 overflow-y-auto">
            {spots.map((s) => {
              const on = s.id === selected;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(s.id);
                      panToVisible(s);
                    }}
                    aria-pressed={on}
                    className={`flex w-full items-center gap-3 rounded-r16 px-3 py-2.5 text-left ${on ? "bg-sea-soft" : "hover:bg-bg-base"}`}
                  >
                    <IconTile icon={s.kind === "center" ? Recycle : Trash2} size={40} tone={on ? "deep" : "sunken"} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-medium">{s.name}</span>
                      {s.addr && <span className="block truncate text-caption text-ink-primary">{s.addr}</span>}
                      <span className="block truncate text-caption text-ink-secondary">
                        도보 {walk(s.distance)}분 · {s.kind === "center" ? "요일과 상관없이 배출 가능(운영 시간 확인)" : todayLine}
                      </span>
                    </span>
                    <span className="font-num text-num-s text-ink-primary">{s.distance}m</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {sel ? (
          <a
            href={`https://map.kakao.com/link/to/${encodeURIComponent(sel.name)},${sel.lat},${sel.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex h-12 items-center justify-center gap-2 rounded-r16 bg-sea text-body font-medium text-on-brand"
          >
            <Navigation size={18} strokeWidth={1.75} aria-hidden /> 카카오맵으로 길찾기
          </a>
        ) : (
          <Link href="/" className="mt-3 flex h-12 items-center justify-center rounded-r16 border border-line text-body font-medium text-sea">
            오늘 배출 다시 보기
          </Link>
        )}
        <p className="mt-2 flex items-center justify-center gap-1 text-label text-ink-secondary">
          <Info size={14} strokeWidth={1.75} aria-hidden /> 위치는 카카오 지도 검색 결과이며 저장하지 않아요
        </p>
        </div>
        {today && <span className="sr-only">기준 날짜 {today}</span>}
      </section>
    </main>
  );
}
