"use client";
// 내 정보 > 캘린더 구독: 배출·장날·관심 행사를 구글/애플 캘린더에 넣는 구독 주소를 만든다.
// 주소에는 동네 코드와 고른 항목(시장·행사 코드)만 들어간다. 이름·위치·체류 기간은 넣지 않는다.
import { useState } from "react";
import { CalendarPlus, Copy } from "lucide-react";
import { calendarUrl, CAL_DAYS, type CalInclude } from "@/lib/calendar";
import { marketById } from "@/lib/markets";
import { Card } from "./ui";
import { usePlace } from "./PlaceProvider";
import { useInterests } from "./Interests";
import { Toast } from "./Toast";

const OPTIONS: { id: CalInclude; label: string }[] = [
  { id: "waste", label: "배출 가능 품목(날짜별)" },
  { id: "market", label: "오일장 장날" },
  { id: "event", label: "관심 등록한 행사" },
];

export function CalendarSubscribe() {
  const { place } = usePlace();
  const { list } = useInterests();
  const [inc, setInc] = useState<CalInclude[]>(["waste", "market", "event"]);
  const [toast, setToast] = useState<string | null>(null);
  const favMarkets = list.filter((x) => x.kind === "market" && marketById(x.id)).map((x) => x.id);
  const favEvents = list.filter((x) => x.kind === "event").map((x) => x.id);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://jeju-haru.vercel.app";
  const url = calendarUrl(origin, { place: place.id, include: inc, markets: favMarkets, events: favEvents });
  const webcal = url.replace(/^https?:\/\//, "webcal://");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const none = inc.length === 0;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setToast("구독 주소를 복사했어요");
    } catch {
      setToast("복사하지 못했어요. 주소를 길게 눌러 복사해 주세요");
    }
  }

  return (
    <Card className="mt-3 px-5 py-4" aria-labelledby="cal-title">
      <h2 id="cal-title" className="flex items-center gap-2 text-heading">
        <CalendarPlus size={20} strokeWidth={1.75} className="text-sea" aria-hidden /> 캘린더 구독
      </h2>
      <p className="mt-1 text-caption text-ink-secondary">
        {place.name} 기준 배출·장날을 휴대폰 캘린더에 넣어 두면 앱을 열지 않아도 알 수 있어요. 오늘부터 {CAL_DAYS}일치가 들어가고 캘린더가 알아서 새로 받아요.
      </p>
      <fieldset className="mt-3">
        <legend className="sr-only">캘린더에 넣을 항목</legend>
        {OPTIONS.map((o) => (
          <label key={o.id} className="flex min-h-11 items-center gap-3 text-body text-ink-primary">
            <input
              type="checkbox"
              className="h-5 w-5 accent-sea"
              checked={inc.includes(o.id)}
              onChange={(e) => setInc((cur) => (e.target.checked ? [...cur, o.id] : cur.filter((x) => x !== o.id)))}
            />
            <span className="flex-1">
              {o.label}
              {o.id === "market" && (
                <span className="block text-caption text-ink-secondary">
                  {favMarkets.length ? `하트 누른 시장 ${favMarkets.length}곳` : `하트 누른 시장이 없어서 ${place.name}에서 가까운 시장(15km 안, 최대 3곳)`}
                </span>
              )}
              {o.id === "event" && <span className="block text-caption text-ink-secondary">{favEvents.length ? `하트 누른 행사 ${favEvents.length}개` : "하트 누른 행사가 아직 없어요"}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      {none ? (
        <p className="mt-2 text-caption text-warn" role="alert">
          넣을 항목을 하나 이상 골라 주세요.
        </p>
      ) : (
        <>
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
            <a href={google} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center rounded-r12 bg-sea-soft px-3 text-label font-semibold text-sea">
              구글 캘린더에 추가
            </a>
            <a href={webcal} className="flex min-h-11 items-center justify-center rounded-r12 bg-sea-soft px-3 text-label font-semibold text-sea">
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
              <li>동네나 하트를 바꾸면 주소가 바뀌어요. 새 주소로 다시 추가해 주세요.</li>
              <li>주소에는 동네 코드와 고른 시장·행사 코드만 들어가요. 이름·위치·체류 기간은 들어가지 않아요.</li>
              <li>배출 규칙과 장날은 앱과 같은 공식 자료이고, 각 일정 설명에 출처와 마지막 확인일이 있어요.</li>
            </ul>
          </details>
        </>
      )}
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </Card>
  );
}
