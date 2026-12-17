"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, CalendarRange, Store, MessagesSquare, UserRound } from "lucide-react";

// 2026-12-18 사용자 결정: 물어보기 탭은 빼고(떠 있는 돋보기 버튼으로), 장터와 행사를 한 칸(장·행사)으로 합치고, 커뮤니티·내 정보를 넣는다.
const TABS = [
  { href: "/", label: "오늘", icon: House, also: [] as string[] },
  { href: "/week", label: "주간", icon: CalendarRange, also: [] as string[] },
  { href: "/market", label: "장·행사", icon: Store, also: ["/events"] },
  { href: "/community", label: "커뮤니티", icon: MessagesSquare, also: [] as string[] },
  { href: "/me", label: "내 정보", icon: UserRound, also: ["/privacy"] },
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
        {TABS.map(({ href, label, icon: I, also }) => {
          const active = href === "/" ? path === "/" : [href, ...also].some((p) => path.startsWith(p));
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
