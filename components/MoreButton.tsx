"use client";
// 긴 목록 카드의 "간략히 ↔ 펼쳐 보기" 버튼. 기본은 간략히(앞 몇 개만), 누르면 전부 보여 준다. (2026-12-19 사용자 요청)
import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/** 목록을 앞 limit개만 보여 주는 상태. shown: 지금 보여 줄 목록, hidden: 숨긴 개수 */
export function useMore<T>(items: T[], limit: number) {
  const [open, setOpen] = useState(false);
  const hidden = Math.max(0, items.length - limit);
  return { open, toggle: () => setOpen((v) => !v), hidden, shown: open || hidden === 0 ? items : items.slice(0, limit) };
}

/** 펼침 상태만(요약 ↔ 자세히처럼 목록 개수가 아닌 경우) */
export function useOpen() {
  const [open, setOpen] = useState(false);
  return { open, toggle: () => setOpen((v) => !v) };
}

/** 숨긴 것이 없으면 아무것도 그리지 않는다 */
export function MoreButton({ open, hidden, onToggle, unit = "개", label, className = "" }: { open: boolean; hidden: number; onToggle: () => void; unit?: string; label?: string; className?: string }) {
  if (hidden <= 0) return null;
  const I = open ? ChevronUp : ChevronDown;
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className={`inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea ${className}`}>
      {open ? "간략히 보기" : label ?? `${hidden}${unit} 더 보기`}
      <I size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** 카드 맨 아래 한 줄: "더 보기" 버튼과 "출처 보기"를 나란히(카드 높이 줄이기, 2026-12-19 사용자 요청).
 *  출처를 펼치면 그 칸만 아래 줄로 넓게 내려간다. */
export function CardFooter({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-start gap-x-4 [&>details]:mt-0 [&>details[open]]:basis-full [&>details:not([open])>div]:hidden ${className}`}>{children}</div>;
}
