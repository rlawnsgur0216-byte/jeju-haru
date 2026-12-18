"use client";
// 내 정보 > 캘린더 구독: 하트를 누른 시장의 장날을 구글/애플 캘린더에 넣는 구독 주소를 만든다(배출 일정은 넣지 않음).
// 행사는 구독이 아니라 행사마다 "캘린더에 추가" 버튼으로 넣는다.
// 주소에는 시장 코드만 들어간다. 이름·위치·체류 기간·동네는 넣지 않는다.
// 한 번 구독한 주소는 하트가 바뀌어도 캘린더 쪽에서 자동으로 바뀌지 않으므로, 마지막으로 복사·추가한 주소를
// 이 기기(localStorage)에 기억해 두었다가 지금 주소와 다르면 눈에 띄게 알려 준다.
import { useEffect, useState } from "react";
import { AlertTriangle, CalendarPlus, Copy } from "lucide-react";
import { calendarUrl, CAL_DAYS } from "@/lib/calendar";
import { marketById } from "@/lib/markets";
import { Card } from "./ui";
import { useInterests } from "./Interests";
import { Toast } from "./Toast";

const LAST_KEY = "jh.cal.lastUrl";

function readLast(): string | null {
  try {
    const v = localStorage.getItem(LAST_KEY);
    return v && v.length < 600 && v.includes("/api/calendar") ? v : null;
  } catch {
    return null;
  }
}

export function CalendarSubscribe() {
  const { list } = useInterests();
  const [toast, setToast] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => setLast(readLast()), []);
  const favMarkets = list.filter((x) => x.kind === "market" && marketById(x.id)).map((x) => x.id);
  const names = favMarkets.map((id) => marketById(id)!.name);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://jeju-haru.vercel.app";
  const url = calendarUrl(origin, favMarkets);
  const changed = !!url && !!last && last !== url;

  function remember() {
    if (!url) return;
    try {
      localStorage.setItem(LAST_KEY, url);
    } catch {
      /* 저장 못 해도 구독은 된다 */
    }
    setLast(url);
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      remember();
      setToast("구독 주소를 복사했어요");
    } catch {
      setToast("복사하지 못했어요. 주소를 길게 눌러 복사해 주세요");
    }
  }

  return (
    <Card className="mt-3 px-5 py-4" aria-labelledby="cal-title">
      <h2 id="cal-title" className="flex items-center gap-2 text-heading">
        <CalendarPlus size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 장날 캘린더 구독
      </h2>
      {!url ? (
        <p className="mt-2 text-body text-ink-primary">
          시장에 하트를 누르면 장날이 캘린더에 들어가요.
          <span className="mt-1 block text-caption text-ink-secondary">장·행사 탭의 시장이나 시장 상세에서 ♡를 눌러 주세요. 행사는 행사마다 &lsquo;캘린더에 추가&rsquo; 버튼으로 넣을 수 있어요.</span>
        </p>
      ) : (
        <>
          <p className="mt-1 text-caption text-ink-secondary">
            하트 누른 시장 {favMarkets.length}곳({names.join(", ")})의 장날이 오늘부터 {CAL_DAYS}일치 들어가고, 캘린더가 알아서 새로 받아요. 배출 일정은 넣지 않아요.
          </p>
          {changed && (
            <div role="status" className="mt-3 flex gap-2 rounded-r12 border border-warn bg-warn-soft px-3 py-2.5 text-caption text-ink-primary">
              <AlertTriangle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warn" aria-hidden />
              <span>
                <b className="block text-body">구독 주소가 바뀌었어요. 캘린더에서 다시 추가해 주세요.</b>
                하트를 바꿔도 이미 구독한 캘린더는 예전 주소 그대로라 자동으로 바뀌지 않아요. 새 주소로 추가하고, 예전 구독은 캘린더 앱에서 지워 주세요.
              </span>
            </div>
          )}
          <label className="mt-3 block text-caption font-medium text-ink-secondary" htmlFor="cal-url">
            구독 주소
          </label>
          <div className="mt-1 flex gap-2">
            <input id="cal-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-h-11 min-w-0 flex-1 rounded-r12 bg-bg-sunken px-3 font-num text-caption text-ink-primary" />
            <button type="button" onClick={copy} className="flex min-h-11 shrink-0 items-center gap-1 rounded-r12 bg-sea px-3 text-label font-semibold text-on-brand">
              <Copy size={16} strokeWidth={1.75} aria-hidden /> 복사
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url.replace(/^https?:\/\//, "webcal://"))}`} onClick={remember} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center rounded-r12 bg-sea-soft px-3 text-label font-semibold text-sea">
              구글 캘린더에 추가
            </a>
            <a href={url.replace(/^https?:\/\//, "webcal://")} onClick={remember} className="flex min-h-11 items-center justify-center rounded-r12 bg-sea-soft px-3 text-label font-semibold text-sea">
              애플 캘린더에 추가
            </a>
          </div>
          <details className="mt-3 text-caption text-ink-secondary">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-primary">추가하는 방법</summary>
            <ul className="list-disc space-y-1 pb-1 pl-5">
              <li>
                <b>구글 캘린더</b>: 컴퓨터에서 &lsquo;구글 캘린더에 추가&rsquo;를 누르거나, calendar.google.com → 왼쪽 &lsquo;다른 캘린더 +&rsquo; → &lsquo;URL로 추가&rsquo;에 복사한 주소를 붙여 넣어요. 휴대폰 구글 캘린더 앱에서는 URL 추가가 안 되지만, 한 번 추가하면 휴대폰에도 보여요.
              </li>
              <li>
                <b>아이폰(애플 캘린더)</b>: &lsquo;애플 캘린더에 추가&rsquo;를 누르고 &lsquo;구독&rsquo;을 눌러요. 안 되면 설정 → 캘린더 → 계정 → 계정 추가 → 기타 → &lsquo;구독 캘린더 추가&rsquo;에 주소를 붙여 넣어요.
              </li>
              <li>하트를 바꾸면 주소가 바뀌어요. 이미 구독한 캘린더는 저절로 바뀌지 않으니 새 주소로 다시 추가해 주세요.</li>
              <li>주소에는 시장 코드만 들어가요. 이름·위치·체류 기간은 들어가지 않아요.</li>
              <li>장날은 앱과 같은 자료이고, 각 일정 설명에 출처와 마지막 확인일이 있어요.</li>
            </ul>
          </details>
        </>
      )}
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </Card>
  );
}
