"use client";
// 사진 크게 보기: 검은 배경에 원본 비율 그대로(잘림 없이) 보여 준다. 옆으로 넘기기, 닫기 버튼·Esc·바깥 누르기로 닫기.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { SpinRing } from "../ui";

export function Lightbox({ urls, alts, start, onClose }: { urls: (string | null)[]; alts: string[]; start: number; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [i, setI] = useState(start);
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    // 고른 사진 위치로 바로 이동
    const el = box.current;
    if (el) el.scrollLeft = el.clientWidth * start;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const b = box.current;
        if (b) b.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * b.clientWidth, behavior: "smooth" });
      }
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // 뒤 화면이 같이 스크롤되지 않게
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [start]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="사진 크게 보기" className="fixed inset-0 z-50 flex flex-col bg-ink-primary" onClick={onClose}>
      <div className="flex items-center justify-between px-3 pt-[calc(env(safe-area-inset-top)+8px)] text-on-deep">
        <span className="px-2 font-num text-label" aria-live="polite">
          {urls.length > 1 ? `${i + 1}/${urls.length}` : ""}
        </span>
        <button ref={closeBtn} type="button" onClick={onClose} aria-label="사진 닫기" className="flex h-11 w-11 items-center justify-center rounded-full">
          <X size={24} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <div
        ref={box}
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto"
      >
        {urls.map((u, k) => (
          <div key={k} className="relative flex h-full w-full shrink-0 snap-center items-center justify-center p-2">
            {!loaded[k] && (
              <span className="absolute inset-0 flex items-center justify-center text-on-deep" aria-hidden>
                <SpinRing size={28} />
              </span>
            )}
            {u && (
              // eslint-disable-next-line @next/next/no-img-element -- 서명된 임시 주소를 원본 크기로 보여 준다
              <img src={u} alt={alts[k] ?? ""} onLoad={() => setLoaded((m) => ({ ...m, [k]: true }))} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full object-contain" />
            )}
          </div>
        ))}
      </div>
      <p className="pb-[calc(env(safe-area-inset-bottom)+12px)] text-center text-label text-on-deep-muted">바깥을 누르거나 ✕를 누르면 닫혀요</p>
    </div>,
    document.body,
  );
}
