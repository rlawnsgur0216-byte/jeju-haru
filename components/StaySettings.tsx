"use client";
// 내 정보 > 내 제주 설정: 숙소 동네, 입도일(퇴도일은 받지 않음). 이 기기에만 저장하고 서버로 보내지 않는다.
import { useEffect, useState } from "react";
import { House } from "lucide-react";
import { PLACES } from "@/lib/locations";
import { checkStay, stayBounds, type StayErrors } from "@/lib/stay";
import { kst } from "@/lib/date";
import { Card } from "./ui";
import { useStay } from "./useStay";
import { Toast } from "./Toast";
import { useNow } from "./hooks";

export function StaySettings() {
  const { stay, save } = useStay();
  const [home, setHome] = useState("");
  const [arrive, setArrive] = useState("");
  const [errors, setErrors] = useState<StayErrors>({});
  const [toast, setToast] = useState<string | null>(null);

  // 저장된 값을 입력 칸에 채운다(기기 저장소는 화면이 뜬 뒤에 읽힌다)
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- 저장된 값을 입력 칸에 한 번 채움 */
    setHome(stay.home ?? "");
    setArrive(stay.arrive ?? "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [stay]);

  // 오늘 날짜는 화면이 뜬 뒤(기기 시각)에 정한다: 서버 HTML과 달라 생기는 불일치 방지
  const now = useNow();
  const today = kst(now ?? undefined).ymd;
  const bounds = now ? stayBounds(today) : null;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const bad = (name: string) => (f.elements.namedItem(name) as HTMLInputElement | null)?.validity.badInput ?? false;
    const r = checkStay({ home, arrive, arriveBad: bad("arrive") }, today);
    setErrors(r.errors);
    if (Object.keys(r.errors).length) return; // 틀린 칸이 있으면 저장하지 않는다
    setToast(save(r.stay) ? "내 제주 설정을 저장했어요" : "이 브라우저에서는 저장할 수 없어요");
  }
  function clearAll() {
    setErrors({});
    setToast(save({}) ? "내 제주 설정을 지웠어요" : "이 브라우저에서는 지울 수 없어요");
  }

  const field = "mt-1 min-h-11 w-full rounded-r12 bg-bg-sunken px-3 text-body text-ink-primary";
  const err = (k: keyof StayErrors) =>
    errors[k] ? (
      <p id={`stay-${k}-err`} className="mt-1 text-caption text-risk">
        {errors[k]}
      </p>
    ) : null;

  return (
    <Card className="mt-3 px-5 py-4" aria-labelledby="stay-title">
      <h2 id="stay-title" className="flex scroll-mt-4 items-center gap-2 text-heading">
        <House size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 내 제주 설정
      </h2>
      <p className="mt-1 text-caption text-ink-secondary">모두 선택 사항이에요. 이 기기에만 저장되고 서버로 보내지 않아요.</p>
      <form id="stay" onSubmit={onSubmit} noValidate className="mt-3 flex flex-col gap-3">
        <label className="block text-label font-medium text-ink-secondary">
          숙소 동네
          <select value={home} onChange={(e) => setHome(e.target.value)} className={field} aria-invalid={!!errors.home} aria-describedby={errors.home ? "stay-home-err" : undefined}>
            <option value="">설정 안 함</option>
            {PLACES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div aria-live="assertive">{err("home")}</div>
        <label className="block text-label font-medium text-ink-secondary">
          입도일(제주에 온 날)
          <input type="date" name="arrive" min={bounds?.arriveMin} max={bounds?.arriveMax} value={arrive} onChange={(e) => setArrive(e.target.value)} className={field} aria-invalid={!!errors.arrive} aria-describedby={errors.arrive ? "stay-arrive-err" : undefined} />
        </label>
        {/* 오류 문장은 이 칸에 넣는다: 화면 읽기 프로그램이 바로 읽도록 aria-live를 항상 두고 내용만 바꾼다 */}
        <div aria-live="assertive" aria-atomic="true">
          {err("arrive")}
        </div>
        <p className="text-caption text-ink-secondary">숙소 동네를 정하면 클린하우스 지도가 그 동네 기준으로 열리고, 입도일을 넣으면 홈에 제주살이 며칠째인지 보이고, 글을 쓸 때 경력을 붙일 수 있어요(붙일지는 글마다 골라요).</p>
        <div className="flex gap-2">
          <button type="submit" className="min-h-11 flex-1 rounded-r12 bg-sea px-3 text-label font-semibold text-on-brand">
            저장
          </button>
          {(stay.home || stay.arrive) && (
            <button type="button" onClick={clearAll} className="min-h-11 rounded-r12 bg-bg-sunken px-4 text-label font-semibold text-ink-secondary">
              지우기
            </button>
          )}
        </div>
      </form>
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </Card>
  );
}
