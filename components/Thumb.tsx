"use client";
import { useState, type ComponentType, type SVGProps } from "react";

type Icon = ComponentType<SVGProps<SVGSVGElement> & { size?: number; strokeWidth?: number }>;

/** 목록 앞 사진 칸: 사진이 있으면 보여 주고, 없거나 못 불러오면 기본 아이콘(icon, 없으면 빈 바탕)을 보여 준다. 크기 56px, 모서리 둥글게. */
export function Thumb({ src: first, fallbackSrc, alt = "", size = 56, className = "", icon: FallbackIcon }: { src?: string | null; fallbackSrc?: string | null; alt?: string; size?: 48 | 56 | 64; className?: string; icon?: Icon }) {
  // 첫 사진이 깨지면 큰 사진(fallbackSrc)으로 한 번 더, 그것도 깨지면 기본 그림
  const [fails, setFails] = useState(0);
  const src = fails === 0 ? first : fails === 1 && fallbackSrc ? fallbackSrc : null;
  const broken = !!first && !src;
  const box = size === 48 ? "h-12 w-12" : size === 64 ? "h-16 w-16" : "h-14 w-14";
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-r12 ${!src || broken ? "bg-sea-soft text-sea" : "bg-bg-sunken"} ${box} ${className}`} aria-hidden={!src || broken ? true : undefined}>
      {(!src || broken) && FallbackIcon && <FallbackIcon size={size === 48 ? 22 : 26} strokeWidth={1.75} aria-hidden />}
      {src && !broken && (
        // 외부 사진(관광공사·문화정보원)이라 next/image 대신 일반 img로 늦게 불러온다
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFails((n) => n + 1)} className="h-full w-full object-cover" />
      )}
    </span>
  );
}
