"use client";
// 장소 이름으로 관광공사 사진을 찾아 사진 칸에 넣는다. 못 찾으면 빈 칸.
import { useEffect, useState, type ComponentProps } from "react";
import { MapPin, Store } from "lucide-react";
import { Thumb } from "./Thumb";

type Photo = { image: string; fallback?: string | null; title: string; credit: string } | null;
const memo = new Map<string, Promise<Photo>>();

function lookup(name: string): Promise<Photo> {
  let p = memo.get(name);
  if (!p) {
    p = fetch(`/api/photo?v=8&q=${encodeURIComponent(name)}`)
      .then((r) => (r.ok ? r.json() : { photo: null }))
      .then((j) => (j?.photo ?? null) as Photo)
      .catch(() => null);
    memo.set(name, p);
  }
  return p;
}

export function PlacePhoto({ name, size = 56, className = "", icon = MapPin, src }: { name: string; size?: 48 | 56 | 64; className?: string; icon?: ComponentProps<typeof Thumb>["icon"]; src?: string | null }) {
  const [photo, setPhoto] = useState<Photo>(null);
  useEffect(() => {
    let alive = true;
    // 이미 사진이 있으면(행사 포스터 등) 찾지 않는다
    if (src || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    lookup(name).then((p) => alive && setPhoto(p));
    return () => {
      alive = false;
    };
  }, [name, src]);
  if (src) return <Thumb src={src} alt={`${name} 사진`} size={size} className={className} icon={icon} />;
  return <Thumb src={photo?.image} fallbackSrc={photo?.fallback} alt={photo ? `${name} 사진(${photo.credit})` : ""} size={size} className={className} icon={icon} />;
}

/** 시장 사진(없으면 가게 그림). 서버 화면에서 아이콘(함수)을 넘길 수 없어 따로 둔다. */
export function MarketPhoto({ name, size = 56 }: { name: string; size?: 48 | 56 | 64 }) {
  return <PlacePhoto name={name} size={size} icon={Store} />;
}

/** 사진 출처 한 줄(목록 아래) */
export function PhotoCredit() {
  return <span className="block text-label text-ink-secondary">사진: 한국관광공사(공공누리)·비짓제주 제공(출처 표시) · 사진이 없는 곳은 기본 그림</span>;
}
