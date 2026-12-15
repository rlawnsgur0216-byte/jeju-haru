import { WifiOff } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "오프라인" };

export default function OfflinePage() {
  return (
    <main id="main" className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 px-5 text-center">
      <WifiOff size={32} strokeWidth={1.75} className="text-ink-tertiary" aria-hidden />
      <h1 className="text-title-m">인터넷 연결이 없어요</h1>
      <p className="text-body text-ink-secondary">연결되면 다시 불러올게요. 한 번 열었던 화면은 마지막 자료로 볼 수 있어요.</p>
      <Link href="/" className="mt-2 inline-flex min-h-11 items-center rounded-full bg-sea px-5 text-body font-medium text-on-brand">
        오늘 화면으로
      </Link>
    </main>
  );
}
