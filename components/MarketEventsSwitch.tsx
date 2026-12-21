"use client";
// '장·행사' 탭 위쪽 전환: 오일장 달력(/market) ↔ 제주 행사(/events). 두 화면을 한 탭으로 묶는다(2026-12-18 사용자 결정).
import Link from "next/link";

export function MarketEventsSwitch({ current }: { current: "market" | "events" }) {
  const items = [
    { id: "market", href: "/market", label: "오일장" },
    { id: "events", href: "/events", label: "행사·공연·전시" },
  ] as const;
  return (
    <nav aria-label="장·행사 화면 고르기" className="grid grid-cols-2 gap-1 rounded-full bg-bg-sunken p-1">
      {items.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          replace
          aria-current={current === t.id ? "page" : undefined}
          className={`flex min-h-11 items-center justify-center rounded-full text-body ${current === t.id ? "bg-warn-soft font-semibold text-ink-primary shadow-card" : "text-ink-secondary"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
