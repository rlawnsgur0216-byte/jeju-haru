import Link from "next/link";
import { Sparkles } from "lucide-react";
import { PageHeader, Card, DemoChip } from "@/components/ui";

export const metadata = { title: "물어보기" };

// Phase 5에서 Agent(도구 호출·스트리밍·데모 모드)로 교체한다. 지금은 준비 중임을 분명히 보여 준다.
export default function Page() {
  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <PageHeader eyebrow="제주 하루 Agent" title="물어보기" />
      <Card className="p-5">
        <p className="flex items-center gap-2 text-heading">
          <Sparkles size={20} strokeWidth={1.75} className="text-sea" aria-hidden /> Agent 준비 중 <DemoChip label="준비 중" />
        </p>
        <p className="mt-2 text-body text-ink-secondary">
          날씨·배출·장터·클린하우스 자료를 직접 찾아보고 답하는 Agent를 만들고 있어요. 그동안 아래 화면에서 바로 확인할 수 있어요.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            ["/", "오늘 배출"],
            ["/market", "이번 주 장날"],
            ["/map", "근처 클린하우스"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="inline-flex min-h-11 items-center rounded-full border border-line bg-bg-raised px-4 text-body font-medium text-sea">
              {label}
            </Link>
          ))}
        </div>
      </Card>
    </main>
  );
}
