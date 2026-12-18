"use client";
// 입주 첫 주 체크리스트. 항목은 data/start-checklist.json, 체크 상태는 이 기기(localStorage)에만 저장한다.
// 출처 주소나 확인일이 없는 항목은 '확인 필요'로 보이고 체크할 수 없다.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, ExternalLink } from "lucide-react";
import { CHECK_KEY, CHECKLIST, parseDone, toggleDone, type CheckItem } from "@/lib/checklist";
import { Card, Chip, EmptyState, VerifyChip } from "../ui";
import { BackLink } from "../BackLink";

export function StartScreen() {
  const [done, setDone] = useState<string[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    let v: string[] = [];
    try {
      v = parseDone(localStorage.getItem(CHECK_KEY));
    } catch {
      /* 저장소를 못 쓰는 브라우저 */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 기기에 저장된 체크 기록을 한 번 불러온다
    setDone(v);
  }, []);

  function toggle(item: CheckItem) {
    const next = toggleDone(done, item);
    setDone(next);
    try {
      localStorage.setItem(CHECK_KEY, JSON.stringify(next));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }

  const checkable = CHECKLIST.filter((i) => i.checkable);
  const doneCount = checkable.filter((i) => done.includes(i.id)).length;
  const hasExample = CHECKLIST.some((i) => i.example);

  return (
    <main id="main" className="flex flex-col gap-3 px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <header className="pt-2">
        <BackLink fallback="/me" />
        <h1 className="text-title-l">입주 첫 주 체크리스트</h1>
        <p className="text-caption text-ink-secondary">체크 기록은 이 기기에만 저장돼요 · 항목마다 공식 안내 출처가 있어요</p>
      </header>

      {hasExample && (
        <p className="rounded-r12 bg-warn-soft px-4 py-3 text-caption text-warn" role="note">
          지금은 예시 항목만 있어요. 공식 자료로 확인한 항목을 채우는 중이에요.
        </p>
      )}
      {saveFailed && (
        <p className="rounded-r12 bg-warn-soft px-4 py-3 text-caption text-warn" role="alert">
          이 브라우저에서는 체크 기록을 저장할 수 없어요. 화면을 닫으면 사라져요.
        </p>
      )}

      {CHECKLIST.length === 0 ? (
        <Card>
          <EmptyState title="체크리스트를 준비하고 있어요" body="공식 자료로 확인한 항목이 생기면 여기에 보여요." />
        </Card>
      ) : (
        <>
          <p className="font-num text-body font-semibold text-ink-primary" aria-live="polite">
            {doneCount}/{checkable.length} 완료
            {checkable.length < CHECKLIST.length && <span className="ml-1 text-caption font-normal text-ink-secondary">(확인 필요 {CHECKLIST.length - checkable.length}개는 제외)</span>}
          </p>
          <ul className="flex flex-col gap-3">
            {CHECKLIST.map((item) => (
              <li key={item.id}>
                <Row item={item} checked={done.includes(item.id)} onToggle={() => toggle(item)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

function Row({ item, checked, onToggle }: { item: CheckItem; checked: boolean; onToggle: () => void }) {
  const titleId = `chk-${item.id}`;
  return (
    <Card className="px-4 py-3">
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-labelledby={titleId}
          aria-disabled={!item.checkable}
          aria-describedby={item.checkable ? undefined : `${titleId}-why`}
          onClick={item.checkable ? onToggle : undefined}
          className={`-m-2 flex h-11 w-11 shrink-0 items-center justify-center ${item.checkable ? "" : "cursor-not-allowed"}`}
        >
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-r6 border-2 ${checked ? "border-sea bg-sea text-on-brand" : item.checkable ? "border-sea" : "border-line bg-bg-sunken"}`}
            aria-hidden
          >
            {checked && <Check size={16} strokeWidth={2.5} />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1">
            {item.example && <Chip tone="neutral">예시</Chip>}
            {!item.checkable && <VerifyChip verified={false} />}
          </div>
          <p id={titleId} className={`mt-1 break-keep text-body font-semibold ${checked ? "text-ink-secondary line-through" : "text-ink-primary"}`}>
            {item.title}
          </p>
          {item.body && <p className="mt-1 break-keep text-caption text-ink-secondary">{item.body}</p>}
          {item.checkable ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-label text-ink-secondary">
              <VerifyChip verified />
              <span>마지막 확인 {item.verifiedAt}</span>
              <a href={item.sourceUrl!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-medium text-sea">
                {item.sourceName || "공식 안내"}
                <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
                <span className="sr-only">(새 창)</span>
              </a>
            </p>
          ) : (
            <p id={`${titleId}-why`} className="mt-2 text-label text-warn">
              출처나 확인일이 없어 아직 체크할 수 없어요.
            </p>
          )}
          {item.link && (
            <Link href={item.link} className="mt-1 inline-flex min-h-11 items-center gap-1 text-caption font-medium text-sea">
              앱에서 보기 <ChevronRight size={14} strokeWidth={1.75} aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}
