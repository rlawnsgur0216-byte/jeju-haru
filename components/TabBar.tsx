"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, CalendarRange, Store, PartyPopper, Sparkles } from "lucide-react";

const TABS = [
  { href: "/", label: "오늘", icon: House },
  { href: "/week", label: "주간", icon: CalendarRange },
  { href: "/market", label: "장터", icon: Store },
  { href: "/events", label: "행사", icon: PartyPopper },
  { href: "/ask", label: "물어보기", icon: Sparkles },
] as const;

export const TABBAR_HEIGHT = 84;

export function TabBar() {
  const path = usePathname();
  return (
    <nav
      aria-label="주요 화면"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 border-t border-line bg-bg-raised"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
    >
      <ul className="grid h-[68px] grid-cols-5 pt-2">
        {TABS.map(({ href, label, icon: I }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href} className="flex justify-center">
              <Link href={href} aria-current={active ? "page" : undefined} className="flex min-h-11 min-w-14 flex-col items-center gap-1">
                <span className={`flex h-8 w-14 items-center justify-center rounded-full ${active ? "bg-sea-soft text-sea" : "text-ink-tertiary"}`}>
                  <I size={22} strokeWidth={1.75} aria-hidden />
                </span>
                <span className={`text-label ${active ? "text-ink-primary" : "text-ink-secondary"}`}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
