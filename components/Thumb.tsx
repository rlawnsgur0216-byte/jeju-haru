"use client";
import { useState } from "react";

/** 목록 앞 사진 칸: 사진이 있으면 보여 주고, 없거나 못 불러오면 빈 바탕(공란)으로 둔다. 크기 56px, 모서리 둥글게. */
export function Thumb({ src, alt = "", size = 56, className = "" }: { src?: string | null; alt?: string; size?: 48 | 56 | 64; className?: string }) {
  const [broken, setBroken] = useState(false);
  const box = size === 48 ? "h-12 w-12" : size === 64 ? "h-16 w-16" : "h-14 w-14";
  return (
    <span className={`block shrink-0 overflow-hidden rounded-r12 bg-bg-sunken ${box} ${className}`} aria-hidden={!src || broken ? true : undefined}>
      {src && !broken && (
        // 외부 사진(관광공사·문화정보원)이라 next/image 대신 일반 img로 늦게 불러온다
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="h-full w-full object-cover" />
      )}
    </span>
  );
}
