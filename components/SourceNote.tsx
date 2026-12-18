import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** 카드 아래 출처·기준 설명: 기본은 "출처 보기" 한 줄로 접고, 누르면 펼친다(키보드: Tab → Enter/Space).
 *  badge(예: 확인됨 칩)는 접혀 있어도 보이게 둔다. */
export function SourceNote({ children, label = "출처 보기", badge, className = "" }: { children: ReactNode; label?: string; badge?: ReactNode; className?: string }) {
  return (
    <details className={`group mt-1 text-caption text-ink-secondary ${className}`}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-medium [&::-webkit-details-marker]:hidden">
        {badge}
        {label}
        <ChevronDown size={14} strokeWidth={1.75} className="motion-safe:transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-1">{children}</div>
    </details>
  );
}
