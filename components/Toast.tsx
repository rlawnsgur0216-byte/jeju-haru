"use client";
// 잠깐 떴다 사라지는 안내. 화면 읽기 프로그램에도 읽어 준다(role="status").
import { useEffect } from "react";
import { CheckCircle2 } from "lucide-react";

export function Toast({ message, onDone, ms = 2400 }: { message: string; onDone: () => void; ms?: number }) {
  useEffect(() => {
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [onDone, ms]);
  return (
    <div
      role="status"
      aria-live="polite"
      className="toast pointer-events-none fixed top-1/2 left-1/2 z-50 flex max-w-[320px] items-center gap-2 rounded-r16 bg-deep px-5 py-4 text-body font-semibold text-on-brand shadow-float"
    >
      <CheckCircle2 size={22} strokeWidth={2} className="shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}
