"use client";
// 장터 위치. 열 때마다 카카오 장소 검색으로 시장 이름을 찾는다.
// 카카오 응답(좌표·주소·장소 ID)은 이 컴포넌트의 메모리에만 두고 저장·캐시하지 않는다.
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Info, MapPin, Navigation, Phone } from "lucide-react";
import { matchMarketPlace, type Market } from "@/lib/markets";
import { KAKAO_KEY, loadKakao } from "@/components/kakao/loadKakao";
import { Card, LoadingBlock, VerifyChip } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Found {
  name: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
}
type State = { kind: "loading" } | { kind: "found"; place: Found } | { kind: "none" } | { kind: "error" } | { kind: "nokey" };

export function MarketLocation({ market }: { market: Market }) {
  const mapEl = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>(KAKAO_KEY ? { kind: "loading" } : { kind: "nokey" });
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
    if (!KAKAO_KEY) return;
    let alive = true;
    loadKakao()
      .then((kakao) => {
        const places = new kakao.maps.services.Places();
        places.keywordSearch(market.name, (data: any[], status: string) => {
          if (!alive) return;
          if (status === kakao.maps.services.Status.ERROR) return setState({ kind: "error" });
          const hit = status === kakao.maps.services.Status.OK ? matchMarketPlace(market, data) : null;
          if (!hit) return setState({ kind: "none" });
          setState({
            kind: "found",
            place: { name: hit.place_name, address: hit.road_address_name || hit.address_name, phone: hit.phone || "", lat: Number(hit.y), lng: Number(hit.x) },
          });
        });
      })
      .catch(() => alive && setState({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [market]);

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

  return (
    <Card className="mt-3 overflow-hidden" aria-labelledby="loc-title">
      <div className="flex items-center justify-between px-4 pt-4">
        <h2 id="loc-title" className="text-heading">시장 위치</h2>
        {state.kind === "found" ? <VerifyChip verified /> : state.kind !== "loading" && <VerifyChip verified={false} />}
      </div>

      {state.kind === "loading" && (
        <div className="px-4 pt-3 pb-4" aria-busy="true">
          <LoadingBlock label="시장 위치 불러오는 중…" className="h-44 rounded-r16" />
        </div>
      )}

      {state.kind === "found" && (
        <>
          <div ref={mapEl} data-kakao-map role="region" aria-label={`${market.name} 위치 지도`} className="mx-4 mt-3 h-44 overflow-hidden rounded-r16 bg-sea-soft" />
          <div className="px-4 pt-3 pb-4">
            <p className="flex items-start gap-1.5 text-body">
              <MapPin size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-sea" aria-hidden />
              <span>{state.place.address}</span>
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {state.place.phone ? (
                <a
                  href={`tel:${state.place.phone.replace(/[^0-9+]/g, "")}`}
                  aria-label={`${market.name} 전화 걸기, ${state.place.phone}`}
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
                className="flex h-11 items-center justify-center gap-1.5 rounded-r12 bg-sea-soft text-caption font-medium text-sea"
              >
                {copied === "ok" ? <Check size={16} strokeWidth={1.75} aria-hidden /> : <Copy size={16} strokeWidth={1.75} aria-hidden />}
                {copied === "ok" ? "복사했어요" : "주소 복사"}
              </button>
            </div>
            <p role="status" className="sr-only">{copied === "ok" ? "주소를 복사했어요" : ""}</p>
            {copied === "fail" && <p role="alert" className="mt-1 text-caption text-ink-secondary">복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.</p>}
            <a
              href={`https://map.kakao.com/link/to/${encodeURIComponent(market.name)},${state.place.lat},${state.place.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex h-12 items-center justify-center gap-2 rounded-r16 bg-sea text-body font-medium text-on-brand"
            >
              <Navigation size={18} strokeWidth={1.75} aria-hidden /> 카카오맵으로 길찾기
            </a>
            <p className="mt-2 flex items-center justify-center gap-1 text-label text-ink-secondary">
              <Info size={14} strokeWidth={1.75} aria-hidden /> 위치·전화는 카카오 지도 검색 결과이며 저장하지 않아요
            </p>
          </div>
        </>
      )}

      {(state.kind === "none" || state.kind === "error" || state.kind === "nokey") && (
        <div className="px-4 pt-2 pb-4">
          <p className="flex items-start gap-1.5 text-body">
            <MapPin size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-sea" aria-hidden />
            <span>{market.area} 일대</span>
          </p>
          <p role={state.kind === "error" ? "alert" : undefined} className="mt-1 text-caption text-ink-secondary">
            {state.kind === "error"
              ? "지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요. 정확한 위치는 확인 필요예요."
              : state.kind === "nokey"
                ? "지도가 아직 연결되지 않았어요. 정확한 위치는 확인 필요예요."
                : "지도에서 이 시장을 정확히 찾지 못했어요. 정확한 위치는 확인 필요예요."}
          </p>
          <a
            href={`https://map.kakao.com/link/search/${encodeURIComponent(market.name)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea"
          >
            카카오맵에서 직접 찾아보기 <Navigation size={14} strokeWidth={1.75} aria-hidden />
          </a>
        </div>
      )}
    </Card>
  );
}
