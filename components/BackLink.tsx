"use client";
// 화면 안 "뒤로" 버튼: 아이폰 홈 화면 앱(standalone)에는 브라우저 뒤로가기 버튼이 없어서 화면에 둔다.
// 앱 안에서 다른 화면을 거쳐 들어왔으면 직전 화면(오늘·주간·장터)으로, 링크로 바로 열었으면 fallback 주소로 간다.
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

// 이 탭에서 앱 안 화면을 몇 번 옮겼는지(새로고침하면 0부터). 2 이상이면 앱 안의 직전 화면이 있다.
let moves = 0;

/** AppFrame에서 한 번 부른다: 화면(주소)이 바뀔 때마다 센다. */
export function useTrackMoves() {
  const path = usePathname();
  useEffect(() => {
    moves += 1;
  }, [path]);
}

/** iconOnly: 지도 위 알약처럼 좁은 곳에서는 화살표만(읽기 이름은 label) */
export function BackLink({ fallback, label = "뒤로", iconOnly = false }: { fallback: string; label?: string; iconOnly?: boolean }) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      onClick={(e) => {
        if (moves > 1) {
          e.preventDefault();
          router.back();
        }
      }}
      aria-label={iconOnly ? label : undefined}
      className={iconOnly ? "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sea" : "-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-body text-sea"}
    >
      <ChevronLeft size={iconOnly ? 22 : 20} strokeWidth={1.75} aria-hidden /> {iconOnly ? null : label}
    </Link>
  );
}
