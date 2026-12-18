import { notFound } from "next/navigation";
import { ExternalLink, Store } from "lucide-react";
import { BackLink } from "@/components/BackLink";
import { marketById, marketData, daysLabel } from "@/lib/markets";
import { Card, IconTile, VerifyChip } from "@/components/ui";
import { PlacePhoto, PhotoCredit } from "@/components/PlacePhoto";
import { HeartButton } from "@/components/Interests";
import { UpcomingDates } from "./UpcomingDates";
import { MarketLocation } from "./MarketLocation";

export function generateStaticParams() {
  return marketData.markets.map((m) => ({ id: m.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: marketById(id)?.name ?? "장터" };
}

export default async function MarketDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = marketById(id);
  if (!m) notFound();
  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <div className="pt-3">
        <BackLink fallback="/market" />
      </div>
      <header className="flex items-center gap-3 pt-2 pb-4">
        <PlacePhoto name={m.name} size={64} icon={Store} />
        <div className="min-w-0 flex-1">
          <h1 className="text-title-m">{m.name}</h1>
          <p className="text-caption text-ink-secondary">
            {daysLabel(m)} · {m.area}
          </p>
          <PhotoCredit />
        </div>
        <HeartButton item={{ kind: "market", id: m.id, title: m.name, addedAt: "" }} name={m.name} />
      </header>

      <Card className="p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-heading">다가오는 장날</h2>
          <VerifyChip verified={m.verified} />
        </div>
        <UpcomingDates id={m.id} />
      </Card>

      <MarketLocation market={m} />

      <Card className="mt-3 p-4">
        <h2 className="text-heading">정보 출처</h2>
        <dl className="mt-2 grid grid-cols-[88px_1fr] gap-y-1.5 text-caption">
          <dt className="text-ink-secondary">출처</dt>
          <dd>{m.source_name}</dd>
          <dt className="text-ink-secondary">마지막 확인</dt>
          <dd className="font-num">{m.last_verified}</dd>
          <dt className="text-ink-secondary">상태</dt>
          <dd>{m.verified ? "확인됨" : "확인 필요 — 방문 전 시장에 한 번 더 확인하세요"}</dd>
        </dl>
        {m.note && <p className="mt-2 text-caption text-ink-secondary">{m.note}</p>}
        {m.source_url && (
          <a href={m.source_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea">
            출처 열기 <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
          </a>
        )}
        <p className="mt-1 text-caption text-ink-secondary">{marketData.global_notes.holiday}</p>
      </Card>
    </main>
  );
}
