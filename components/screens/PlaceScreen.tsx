"use client";
// 앱 안 장소 지도(/place): 추천 장소·바다·행사 장소·검색 결과·글 장소를 누르면 여기로 온다(시장 상세의 위치 카드와 같은 모양).
// 기본은 앱 지도, 아래에 카카오맵 길찾기와 자세히 보기(후기·영업시간). 열 때마다 카카오 장소 검색으로 찾고,
// 카카오 응답(좌표·주소·장소 ID)은 이 화면의 메모리에만 두고 저장·캐시하지 않는다.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, ExternalLink, Info, MapPin, Navigation, Phone } from "lucide-react";
import { BackLink } from "@/components/BackLink";
import { Card, LoadingBlock } from "@/components/ui";
import { KAKAO_KEY, loadKakao } from "@/components/kakao/loadKakao";
import { usePlace } from "@/components/PlaceProvider";
import { placeById } from "@/lib/locations";
import { addrQueries, pickPlace } from "@/lib/placeLink";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Found {
  name: string;
  kind: string;
  address: string;
  phone: string;
  url: string;
  lat: number;
  lng: number;
}
type State = { kind: "loading" } | { kind: "found"; place: Found } | { kind: "none" } | { kind: "error" } | { kind: "nokey" };

const JEJU_SW = [33.1, 126.1] as const;
const JEJU_NE = [33.6, 127.0] as const;

export function PlaceScreen() {
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const addr = (params.get("addr") ?? "").trim();
  const { place: here } = usePlace();
  const near = placeById(params.get("near")) ?? here;
  const mapEl = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>(KAKAO_KEY && q ? { kind: "loading" } : { kind: "nokey" });
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");

  async function copyAddress(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    setTimeout(() => setCopied("idle"), 2500);
  }

  useEffect(() => {
    if (!KAKAO_KEY || !q) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 검색 시작 표시
    setState({ kind: "loading" });
    loadKakao()
      .then(async (kakao) => {
        const ps = new kakao.maps.services.Places();
        const bounds = new kakao.maps.LatLngBounds(new kakao.maps.LatLng(...JEJU_SW), new kakao.maps.LatLng(...JEJU_NE));
        const search = (text: string) =>
          new Promise<any[] | null>((resolve) =>
            ps.keywordSearch(
              text,
              (data: any[], status: string) => resolve(status === kakao.maps.services.Status.ERROR ? null : status === kakao.maps.services.Status.OK ? data : []),
              { bounds, location: new kakao.maps.LatLng(near.lat, near.lng), size: 15 },
            ),
          );
        // 이름으로 먼저, 없으면 행사 주소로(전체 → 시 뺀 것 → 마지막 낱말)
        let failed = false;
        let hit: any = null;
        for (const text of [q, ...(addr ? addrQueries(addr) : [])]) {
          const list = await search(text);
          if (!alive) return;
          if (list === null) {
            failed = true;
            continue;
          }
          hit = pickPlace(text === q ? q : text, list);
          if (hit) break;
        }
        if (!hit) return setState({ kind: failed ? "error" : "none" });
        setState({
          kind: "found",
          place: {
            name: hit.place_name,
            kind: String(hit.category_name ?? "").split(" > ").at(-1) ?? "",
            address: hit.road_address_name || hit.address_name || "",
            phone: hit.phone || "",
            url: hit.place_url || `https://map.kakao.com/link/search/${encodeURIComponent(hit.place_name)}`,
            lat: Number(hit.y),
            lng: Number(hit.x),
          },
        });
      })
      .catch(() => alive && setState({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [q, addr, near.lat, near.lng]);

  // 지도 그리기(찾았을 때만)
  useEffect(() => {
    if (state.kind !== "found" || !mapEl.current || !window.kakao?.maps) return;
    const kakao = window.kakao;
    const pos = new kakao.maps.LatLng(state.place.lat, state.place.lng);
    const map = new kakao.maps.Map(mapEl.current, { center: pos, level: 4, draggable: true });
    new kakao.maps.CustomOverlay({
      position: pos,
      content:
        '<div style="width:36px;height:36px;border-radius:999px;background:#FF7B25;border:2px solid #FAF7F0;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(46,56,63,.2);transform:translateY(-50%)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FAF7F0" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg></div>',
    }).setMap(map);
  }, [state]);

  const title = state.kind === "found" ? state.place.name : q || "장소";
  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <div className="pt-3">
        <BackLink fallback="/" />
      </div>
      <header className="pt-2 pb-4">
        <h1 className="text-title-m break-keep">{title}</h1>
        {state.kind === "found" && state.place.kind && <p className="text-caption text-ink-secondary">{state.place.kind}</p>}
        {state.kind === "found" && q && state.place.name.replace(/\s/g, "") !== q.replace(/\s/g, "") && (
          <p className="mt-1 text-caption text-ink-secondary">‘{q}’(으)로 찾은 곳이에요. 다른 곳이면 카카오맵에서 다시 찾아 주세요.</p>
        )}
      </header>

      <Card className="overflow-hidden" aria-labelledby="place-loc-title">
        <h2 id="place-loc-title" className="sr-only">위치</h2>
        {state.kind === "loading" && (
          <div className="p-4" aria-busy="true">
            <LoadingBlock label="위치 불러오는 중…" className="h-56 rounded-r16" />
          </div>
        )}

        {state.kind === "found" && (
          <>
            <div ref={mapEl} data-kakao-map role="region" aria-label={`${state.place.name} 위치 지도`} className="mx-4 mt-4 h-56 overflow-hidden rounded-r16 bg-sea-soft" />
            <div className="px-4 pt-3 pb-4">
              {state.place.address && (
                <p className="flex items-start gap-1.5 text-body">
                  <MapPin size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-sea" aria-hidden />
                  <span>{state.place.address}</span>
                </p>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                {state.place.phone ? (
                  <a
                    href={`tel:${state.place.phone.replace(/[^0-9+]/g, "")}`}
                    aria-label={`${state.place.name} 전화 걸기, ${state.place.phone}`}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-r12 bg-sea-soft text-caption font-medium text-sea"
                  >
                    <Phone size={16} strokeWidth={1.75} aria-hidden /> 전화 걸기
                  </a>
                ) : (
                  <span className="flex h-11 items-center justify-center rounded-r12 bg-bg-sunken text-caption text-ink-secondary">전화번호 정보 없음</span>
                )}
                <button
                  type="button"
                  onClick={() => copyAddress(state.place.address)}
                  disabled={!state.place.address}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-r12 bg-sea-soft text-caption font-medium text-sea"
                >
                  {copied === "ok" ? <Check size={16} strokeWidth={1.75} aria-hidden /> : <Copy size={16} strokeWidth={1.75} aria-hidden />}
                  {copied === "ok" ? "복사했어요" : "주소 복사"}
                </button>
              </div>
              <p role="status" className="sr-only">{copied === "ok" ? "주소를 복사했어요" : ""}</p>
              {copied === "fail" && <p role="alert" className="mt-1 text-caption text-ink-secondary">복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.</p>}
              <a
                href={`https://map.kakao.com/link/to/${encodeURIComponent(state.place.name)},${state.place.lat},${state.place.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex h-12 items-center justify-center gap-2 rounded-r16 bg-sea text-body font-medium text-on-brand"
              >
                <Navigation size={18} strokeWidth={1.75} aria-hidden /> 카카오맵으로 길찾기
              </a>
              <a href={state.place.url} target="_blank" rel="noopener noreferrer" className="mt-1 flex min-h-11 items-center justify-center gap-1 text-caption font-medium text-sea">
                카카오맵에서 후기·영업시간 보기 <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
              </a>
              <p className="mt-1 flex items-center justify-center gap-1 text-label text-ink-secondary">
                <Info size={14} strokeWidth={1.75} aria-hidden /> 위치·전화는 카카오 지도 검색 결과이며 저장하지 않아요
              </p>
            </div>
          </>
        )}

        {(state.kind === "none" || state.kind === "error" || state.kind === "nokey") && (
          <div className="p-4">
            {addr && (
              <p className="flex items-start gap-1.5 text-body">
                <MapPin size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-sea" aria-hidden />
                <span>{addr}</span>
              </p>
            )}
            <p role={state.kind === "error" ? "alert" : undefined} className="mt-1 text-caption text-ink-secondary">
              {!q
                ? "어떤 장소인지 알 수 없어요."
                : state.kind === "error"
                  ? "지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."
                  : state.kind === "nokey"
                    ? "지도가 아직 연결되지 않았어요."
                    : "지도에서 이 장소를 찾지 못했어요."}
            </p>
            {q && (
              <a
                href={`https://map.kakao.com/link/search/${encodeURIComponent(addr || q)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea"
              >
                카카오맵에서 직접 찾아보기 <Navigation size={14} strokeWidth={1.75} aria-hidden />
              </a>
            )}
          </div>
        )}
      </Card>
    </main>
  );
}
