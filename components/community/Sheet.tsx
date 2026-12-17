"use client";
// 아래에서 올라오는 창(글쓰기·신고). Esc·바깥 누르면 닫힘, 열리면 첫 입력으로 초점.
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, textarea, select, button[data-autofocus]");
    (first ?? ref.current?.querySelector<HTMLElement>("button"))?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, []); // 열릴 때 한 번만(입력할 때마다 초점이 튀지 않게)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-primary/40" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-[430px] flex-col rounded-t-r28 bg-bg-raised shadow-float"
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-2">
          <h2 id="sheet-title" className="text-heading">{title}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-bg-sunken">
            <X size={20} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto px-5" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 20px)" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
