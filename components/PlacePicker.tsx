"use client";
import { useEffect, useRef, useState } from "react";
import { MapPin, ChevronDown, LocateFixed, X, Check, Search } from "lucide-react";
import { SpinRing } from "./ui";
import { PLACES, nearestPlace } from "@/lib/locations";
import { usePlace } from "./PlaceProvider";

const LOCATING = "위치를 확인하는 중…";

export function PlacePicker() {
  const { place, setPlaceId } = usePlace();
  const [open, setOpen] = useState(false);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [q, setQ] = useState("");
  // 동네 이름이나 "제주시"·"서귀포시"로 거르기. "성산"처럼 읍·면·동을 빼고 써도 찾는다.
  const query = q.replace(/\s+/g, "");
  const shown = query
    ? PLACES.filter((p) => p.name.includes(query) || (p.city === "jeju-si" ? "제주시" : "서귀포시").includes(query) || query.includes(p.name.replace(/(동|읍|면)$/, "")))
    : PLACES;
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => {
    setOpen(false);
    setQ("");
    triggerRef.current?.focus();
  };

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoMsg("이 브라우저는 위치를 지원하지 않아요. 목록에서 골라 주세요.");
      return;
    }
    setGeoMsg(LOCATING);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // 좌표는 가장 가까운 동을 고르는 데만 쓰고 저장·전송하지 않는다.
        const p = nearestPlace(pos.coords.latitude, pos.coords.longitude);
        setPlaceId(p.id);
        setGeoMsg(null);
        close();
      },
      () => setGeoMsg("위치 사용이 허용되지 않았어요. 목록에서 동네를 골라 주세요."),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`동네 선택, 현재 ${place.name}`}
        className="flex h-11 items-center gap-1.5 rounded-full border border-line bg-bg-raised pr-3 pl-3.5 text-body font-medium whitespace-nowrap text-ink-primary"
      >
        <MapPin size={18} strokeWidth={1.75} className="hidden text-sea xs:block" aria-hidden />
        {place.name}
        <ChevronDown size={18} strokeWidth={1.75} className="text-ink-secondary" aria-hidden />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-primary/40" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="place-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80dvh] w-full max-w-[430px] flex-col rounded-t-r28 bg-bg-raised shadow-float"
          >
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <h2 id="place-title" className="text-heading">동네 고르기</h2>
              <button ref={closeRef} type="button" onClick={close} aria-label="닫기" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-bg-sunken">
                <X size={20} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
            <div className="px-5 pb-3">
              <button type="button" onClick={useMyLocation} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-r16 bg-sea text-body font-medium text-on-brand">
                <LocateFixed size={18} strokeWidth={1.75} aria-hidden /> 내 위치로 찾기
              </button>
              <p role={geoMsg === LOCATING ? "status" : undefined} className="mt-2 flex items-center gap-1.5 text-caption text-ink-secondary">
                {geoMsg === LOCATING && <SpinRing size={14} />}
                {geoMsg ?? "위치는 가까운 동을 고르는 데만 쓰고 저장하지 않아요."}
              </p>
            </div>
            <div className="px-5 pb-2">
              <label className="flex h-11 items-center gap-2 rounded-r12 border border-line bg-bg-base px-3 focus-within:border-sea">
                <Search size={18} strokeWidth={1.75} className="shrink-0 text-ink-secondary" aria-hidden />
                <span className="sr-only">동네 이름 검색</span>
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="동네 이름 검색 (예: 성산, 노형)"
                  className="min-w-0 flex-1 bg-transparent text-body text-ink-primary outline-none placeholder:text-ink-secondary"
                />
              </label>
            </div>
            <ul className="overflow-y-auto px-3 pb-6" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 24px)" }}>
              {shown.length === 0 && (
                <li className="px-3 py-4 text-caption text-ink-secondary">
                  &lsquo;{q}&rsquo;에 맞는 동네가 목록에 없어요. 위의 &lsquo;내 위치로 찾기&rsquo;를 쓰면 가장 가까운 동네를 골라 드려요.
                </li>
              )}
              {shown.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaceId(p.id);
                      close();
                    }}
                    aria-pressed={p.id === place.id}
                    className={`flex min-h-11 w-full items-center justify-between rounded-r12 px-3 py-2.5 text-left text-body ${p.id === place.id ? "bg-sea-soft font-medium" : "hover:bg-bg-base"}`}
                  >
                    <span>
                      {p.name} <span className="text-caption text-ink-secondary">{p.city === "jeju-si" ? "제주시" : "서귀포시"}</span>
                    </span>
                    {p.id === place.id && <Check size={18} strokeWidth={1.75} className="text-sea" aria-hidden />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
