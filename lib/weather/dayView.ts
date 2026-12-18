// "하루 보기": 홈·주간·물어보기가 같은 날짜를 똑같이 말하도록, 날씨 자료를 화면에 쓰기 전에 여기서 한 번만 가공한다.
// - 오늘: 하늘은 "지금"(날씨 카드와 같음), 강수확률·최대 바람·비 시작 시각은 "지금부터 자정까지".
//   (기상청 하루 요약은 이미 지난 새벽 예보까지 들어 있어 지금 상황과 어긋난다.) 최고·최저 기온은 하루 전체.
// - 내일부터: 기상청 하루 요약 그대로.
import { kst, type Ymd } from "../date";
import type { DaySummary, WeatherPayload } from "./types";

export interface DayView extends DaySummary {
  isToday: boolean;
  /** rest = 지금부터 자정까지, day = 하루 전체 */
  basis: "rest" | "day";
  /** 오늘 남은 시간에 비·눈이 시작되는 시각("18시", "지금"), 없으면 null */
  wetFrom: string | null;
}

export function dayViews(w: WeatherPayload, now: Date = new Date()): DayView[] {
  const today = kst(now).ymd;
  return w.daily.map((d) => {
    if (d.date !== today || !w.rest) return { ...d, isToday: d.date === today, basis: "day", wetFrom: null };
    return {
      ...d,
      isToday: true,
      basis: "rest",
      cond: w.now.cond,
      pop: w.rest.pop ?? d.pop,
      windMax: w.rest.windMax ?? d.windMax,
      wetFrom: w.rest.wetFrom,
    };
  });
}

export function dayView(w: WeatherPayload, date: Ymd, now: Date = new Date()): DayView | null {
  return dayViews(w, now).find((v) => v.date === date) ?? null;
}

/** 오늘(자료가 어제 받은 것이라 오늘 칸이 없으면 첫 칸) */
export function todayView(w: WeatherPayload, now: Date = new Date()): DayView | null {
  const views = dayViews(w, now);
  return views.find((v) => v.isToday) ?? views[0] ?? null;
}

const WET = new Set(["rain", "sleet", "snow", "shower"]);

/** 3시간 간격 예보에서 비·눈이 이어지는 구간: 시작 예보 시각, 마지막으로 비가 잡힌 예보 시각, 비 소식이 없는 첫 예보 시각(없으면 null = 예보 끝까지) */
export function rainPeriods(timeline: { at: string; cond: string; pop: number | null }[]): { start: string; last_wet: string; dry_from: string | null; pop_max: number | null }[] {
  const out: { start: string; last_wet: string; dry_from: string | null; pop_max: number | null }[] = [];
  let cur: (typeof out)[number] | null = null;
  for (const t of timeline) {
    if (WET.has(t.cond)) {
      if (!cur) cur = { start: t.at, last_wet: t.at, dry_from: null, pop_max: t.pop };
      else {
        cur.last_wet = t.at;
        if (t.pop != null) cur.pop_max = Math.max(cur.pop_max ?? 0, t.pop);
      }
    } else if (cur) {
      cur.dry_from = t.at;
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}
