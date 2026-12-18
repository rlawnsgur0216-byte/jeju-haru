import { MapPinOff } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "페이지를 찾을 수 없어요" };

// 없는 주소(예: /market/잘못된주소, /없는화면)일 때 보이는 한국어 안내
export default function NotFound() {
  return (
    <main id="main" className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 px-5 pb-28 text-center">
      <MapPinOff size={32} strokeWidth={1.75} className="text-ink-tertiary" aria-hidden />
      <h1 className="text-title-m">페이지를 찾을 수 없어요</h1>
      <p className="text-body text-ink-secondary">주소가 바뀌었거나 없는 화면이에요. 주소를 다시 확인하거나 홈에서 다시 찾아 주세요.</p>
      <Link href="/" className="mt-2 inline-flex min-h-11 items-center rounded-full bg-sea px-5 text-body font-medium text-on-brand">
        홈으로 돌아가기
      </Link>
      <Link href="/market" className="inline-flex min-h-11 items-center px-3 text-body font-medium text-sea underline underline-offset-4">
        장·행사 보기
      </Link>
    </main>
  );
}
