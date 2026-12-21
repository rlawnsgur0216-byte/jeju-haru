// 기상청 키가 없을 때 쓰는 "데모" 날씨. 화면에 반드시 "데모"로 표시한다.
// 날짜·동네로 정해지는 가짜 값이라 실제 날씨와 관계없다.
import { kst, addDays, type Ymd } from "../date";
import type { Place } from "../locations";
import type { Cond, DaySummary, HourSlot, WeatherPayload } from "./types";
import { HOURLY_SPAN_H, slotLabel } from "./kma";

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONDS: Cond[] = ["clear", "mostly-cloudy", "mostly-cloudy", "cloudy", "rain", "clear"];

function demoDay(date: Ymd, place: Place, source: "short" | "mid"): DaySummary {
  const r = seeded(`${date}:${place.id}`);
  const base = 6 + Math.round(r() * 5);
  return {
    date,
    cond: CONDS[Math.floor(r() * CONDS.length)],
    tmax: base + 3,
    tmin: base - 3,
    windMax: source === "short" ? Math.round(4 + r() * 11) : null,
    pop: Math.round(r() * 7) * 10,
    source,
  };
}

export function demoWeather(place: Place, now: Date = new Date()): WeatherPayload {
  const k = kst(now);
  const daily = Array.from({ length: 7 }, (_, i) => demoDay(addDays(k.ymd, i), place, i < 3 ? "short" : "mid"));
  const today = daily[0];
  const r = seeded(`${k.ymd}:${place.id}:${k.hour}`);
  const hourly: HourSlot[] = [];
  const nowTemp = Math.round((today.tmin! + (today.tmax! - today.tmin!) * 0.6) * 10) / 10;
  hourly.push({ label: "지금", at: `${k.ymd} ${String(k.hour).padStart(2, "0")}:00`, cond: today.cond, temp: Math.round(nowTemp), wind: today.windMax! - 1 });
  for (let h = k.hour + 1; h <= k.hour + HOURLY_SPAN_H; h++) {
    if (h % 3 === 0) {
      const dayIdx = Math.floor(h / 24);
      const d = daily[dayIdx];
      hourly.push({
        label: slotLabel(h % 24, dayIdx > 0),
        at: `${addDays(k.ymd, dayIdx)} ${String(h % 24).padStart(2, "0")}:00`,
        cond: d.cond,
        temp: Math.round(d.tmin! + r() * (d.tmax! - d.tmin!)),
        wind: Math.max(2, Math.round((d.windMax ?? 6) - r() * 5)),
      });
    }
  }
  return {
    mode: "demo",
    place: { id: place.id, name: place.name, nx: place.nx, ny: place.ny },
    now: { temp: hourly[0].temp, cond: today.cond, wind: hourly[0].wind, observedAt: now.toISOString() },
    today: { tmax: today.tmax, tmin: today.tmin },
    hourly,
    daily,
    timeline: daily.slice(0, 3).flatMap((d, i) =>
      [0, 3, 6, 9, 12, 15, 18, 21]
        .filter((h) => i > 0 || h + 3 > k.hour)
        .map((h) => ({
          at: `${d.date} ${String(h).padStart(2, "0")}:00`,
          cond: d.cond,
          temp: Math.round(d.tmin! + ((d.tmax! - d.tmin!) * (h >= 9 && h <= 15 ? 0.9 : 0.3))),
          wind: Math.max(2, Math.round((d.windMax ?? 6) - (h >= 12 && h <= 15 ? 0 : 2))),
          pop: d.pop,
        })),
    ),
    rest: {
      pop: today.pop,
      windMax: Math.max(...hourly.filter((s) => s.at.startsWith(k.ymd)).map((s) => s.wind ?? 0)),
      wetFrom: ["rain", "sleet", "snow", "shower"].includes(today.cond) ? "지금" : null,
    },
    issued: { ncst: null, short: null, mid: null },
    fetchedAt: now.toISOString(),
    windNote: "4일째부터는 중기예보에 풍속이 없어 바람을 표시하지 않아요.",
    notice: "기상청 키가 아직 없어 데모 날씨를 보여 주고 있어요. 실제 날씨가 아니에요.",
    source: { name: "데모 데이터", url: "", license: "" },
  };
}
