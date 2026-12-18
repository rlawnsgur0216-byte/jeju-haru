"use client";
// 행사 한 줄 옆 "캘린더에 추가": 이 기기에서 .ics 파일을 만들어 내려받거나, 구글 캘린더 일정 추가 화면을 연다.
// 서버로 보내는 것은 없다(구글 링크는 사용자가 누를 때만 열림). 쓰는 칸은 title·start·end·addr·link뿐.
import { useId, useState } from "react";
import { CalendarPlus, Download, ExternalLink } from "lucide-react";
import { eventIcs, googleEventUrl } from "@/lib/calendar";
import type { Ymd } from "@/lib/date";
import type { JejuEvent } from "@/lib/events/types";
import { Toast } from "./Toast";

export function EventCalendarButton({ e, today, className = "", panelClassName = "order-last basis-full" }: { e: JejuEvent; today: Ymd; className?: string; panelClassName?: string }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const panelId = useId();
  const google = googleEventUrl(e, today);
  if (!google) return null; // 이미 끝난 행사

  function download() {
    const ics = eventIcs(e, today, new Date());
    if (!ics) return;
    try {
      const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `jeju-haru-${e.start}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setToast("캘린더 파일을 받았어요. 파일을 열면 캘린더에 추가돼요");
    } catch {
      setToast("이 브라우저에서는 파일을 만들 수 없어요. 구글 캘린더로 추가해 주세요");
    }
  }

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${e.title} 캘린더에 추가`}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-bg-sunken ${className}`}
      >
        <CalendarPlus size={22} strokeWidth={1.75} className={open ? "text-sea" : "text-ink-tertiary"} aria-hidden />
      </button>
      <div id={panelId} hidden={!open} className={`${panelClassName} pb-2 pl-1`}>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={download} className="flex min-h-11 items-center justify-center gap-1 rounded-r12 bg-sea-soft px-2 text-label font-semibold text-sea">
            <Download size={16} strokeWidth={1.75} aria-hidden /> 파일로 받기
          </button>
          <a href={google} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center gap-1 rounded-r12 bg-sea-soft px-2 text-label font-semibold text-sea">
            구글 캘린더 <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
            <span className="sr-only">(새 창)</span>
          </a>
        </div>
        <p className="mt-1 pr-14 text-caption text-ink-secondary xs:pr-0">
          {e.start < today ? "이미 시작한 행사라 오늘부터 끝나는 날까지 넣어요. " : ""}하루 종일 일정으로 들어가요. 일정은 바뀔 수 있으니 공식 안내를 확인하세요.
        </p>
      </div>
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </>
  );
}
