"use client";
// 화면 안 "뒤로" 버튼: 아이폰 홈 화면 앱(standalone)에는 브라우저 뒤로가기 버튼이 없어서 화면에 둔다.
// 앱 안에서 들어왔으면 직전 화면(오늘·주간·장터)으로, 링크로 바로 열었으면 fallback 주소로 간다.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

export function BackLink({ fallback, label = "뒤로" }: { fallback: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      onClick={(e) => {
        const fromApp = typeof document !== "undefined" && document.referrer.startsWith(location.origin) && history.length > 1;
        if (fromApp) {
          e.preventDefault();
          router.back();
        }
      }}
      className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-body text-sea"
    >
      <ChevronLeft size={20} strokeWidth={1.75} aria-hidden /> {label}
    </Link>
  );
}
