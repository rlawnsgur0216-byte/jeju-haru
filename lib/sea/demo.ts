// 키가 없거나 활용신청 승인 전일 때 쓰는 데모 자료. 화면에 반드시 "데모"로 표시한다(실제 운항·관측 아님).
import { addDays, parseYmd, type Ymd } from "../date";
import type { AirData, FerryData, SunDay, TideDay, TideEvent, WarningData } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

/** NOAA 근사식으로 계산한 일출·일몰(한국 표준시). 데모용이며 몇 분 오차가 있을 수 있다. */
export function approxSun(date: Ymd, lat: number, lng: number): SunDay {
  const { year, month, day } = parseYmd(date);
  const n = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
  const g = ((2 * Math.PI) / 365) * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const r = (d: number) => (d * Math.PI) / 180;
  const ha = (Math.acos(Math.cos(r(90.833)) / (Math.cos(r(lat)) * Math.cos(decl)) - Math.tan(r(lat)) * Math.tan(decl)) * 180) / Math.PI;
  return { date, sunrise: clock(720 - 4 * (lng + ha) - eq + 540), sunset: clock(720 - 4 * (lng - ha) - eq + 540) };
}

/** 하루 두 번 밀물·썰물이 약 50분씩 늦어지는 모양만 흉내 낸 데모 물때 */
export function demoTideDay(date: Ymd): TideDay {
  const { year, month, day } = parseYmd(date);
  const base = Date.UTC(2026, 0, 1, 3, 0) / 60000; // 기준 만조(가짜)
  const half = 372.5; // 6시간 12.5분
  const dayStart = Date.UTC(year, month - 1, day) / 60000;
  const events: TideEvent[] = [];
  let k = Math.floor((dayStart - base) / half);
  for (;; k++) {
    const t = base + k * half;
    if (t < dayStart) continue;
    if (t >= dayStart + 1440) break;
    const high = k % 2 === 0;
    // 사리·조금(약 14.8일 주기)을 흉내 내 물높이 차가 날마다 달라지게(가짜 값)
    const amp = 95 + 45 * Math.cos((2 * Math.PI * (t - base)) / (14.77 * 1440));
    events.push({ time: clock(t - dayStart), type: high ? "high" : "low", level: Math.round(high ? 135 + amp : 135 - amp) });
  }
  return { date, events };
}

export function demoWarnings(withSample = false): WarningData {
  return withSample
    ? {
        issuedAt: null,
        effectiveAt: null,
        items: [
          { name: "강풍주의보", kind: "강풍", level: "주의보", areas: ["제주도(제주도북부, 제주도동부)"] },
          { name: "풍랑주의보", kind: "풍랑", level: "주의보", areas: ["제주도앞바다"] },
        ],
        preliminary: ["풍랑 예비특보 · 12월 17일 새벽(00시~06시) : 제주도앞바다(제주도서부앞바다)"],
      }
    : { issuedAt: null, effectiveAt: null, items: [], preliminary: [] };
}

export function demoAir(station: string): AirData {
  return { station, dataTime: null, pm10: { value: 28, grade: "좋음" }, pm25: { value: 14, grade: "좋음" }, worst: "좋음" };
}

export function demoFerry(date: Ymd, islands: { id: string; name: string }[], blocked = false): FerryData {
  return {
    date,
    islands: islands.slice(0, 4).map((isl, i) => {
      const stop = blocked && i === 2;
      return {
        id: isl.id,
        name: isl.name,
        summary: stop ? "blocked" : "ok",
        sailings: [],
        reason: stop ? "풍랑(데모)" : null,
      };
    }),
  };
}

export function demoDays(start: Ymd, n = 7): Ymd[] {
  return Array.from({ length: n }, (_, i) => addDays(start, i));
}
