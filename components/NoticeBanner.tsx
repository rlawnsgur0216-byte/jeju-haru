"use client";
// 홈 맨 위 공지 배너(data/notices.json의 banner:true). 닫으면 이 기기에서는 다시 뜨지 않는다.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Megaphone, X } from "lucide-react";
import notices from "@/data/notices.json";
import { activeBanners, DISMISS_KEY, parseDismissed, type BannerNotice } from "@/lib/banner";
import { kst } from "@/lib/date";
import { VerifyChip } from "./ui";

const ITEMS = notices.items as BannerNotice[];

export function NoticeBanner({ now }: { now: Date }) {
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  useEffect(() => {
    let v: string[] = [];
    try {
      v = parseDismissed(localStorage.getItem(DISMISS_KEY));
    } catch {
      /* 저장소를 못 쓰면 매번 보인다 */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 닫은 공지 기록을 한 번 읽는다
    setDismissed(v);
  }, []);
  if (!dismissed) return null; // 읽기 전에는 그리지 않는다(닫은 공지가 잠깐 보였다 사라지지 않게)
  const list = activeBanners(ITEMS, kst(now).ymd, dismissed);
  if (!list.length) return null;

  function close(id: string) {
    const next = [...(dismissed ?? []), id];
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next.slice(-100)));
    } catch {
      /* 저장 못 해도 이번 화면에서는 닫힌다 */
    }
  }

  return (
    <>
      {list.map((n) => (
        <section key={n.id} aria-labelledby={`nb-${n.id}`} className="rounded-r16 bg-warn-soft px-4 py-3 text-warn">
          <div className="flex items-start gap-2">
            <Megaphone size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 id={`nb-${n.id}`} className="break-keep text-body font-semibold">
                {n.title}
              </h2>
              <p className="mt-0.5 break-keep text-caption">{n.body}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-label">
                {n.verified === false && <VerifyChip verified={false} />}
                {n.last_verified && <span>마지막 확인 {n.last_verified}</span>}
                {n.source_url && (
                  <a href={n.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium underline">
                    공식 안내<span className="sr-only">(새 창)</span>
                  </a>
                )}
                {n.href && (
                  <Link href={n.href} className="inline-flex min-h-11 items-center font-medium underline">
                    자세히
                  </Link>
                )}
              </p>
            </div>
            <button type="button" onClick={() => close(n.id)} aria-label={`공지 닫기: ${n.title}`} className="-mt-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        </section>
      ))}
    </>
  );
}
