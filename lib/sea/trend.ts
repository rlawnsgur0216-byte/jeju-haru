// 이번 주 물때 흐름: 날짜별 만조·간조 높이 차이(조차)로 물이 가장 많이/적게 빠지는 날을 찾는다.
import type { TideDay } from "./types";

export interface TideSpread {
  date: string;
  /** 그날 가장 높은 만조 - 가장 낮은 간조 (cm) */
  range: number;
  lows: string[];
}

export function tideSpread(day: TideDay): TideSpread | null {
  const highs = day.events.filter((e) => e.type === "high" && e.level != null).map((e) => e.level!);
  const lowEv = day.events.filter((e) => e.type === "low" && e.level != null);
  if (!highs.length || !lowEv.length) return null;
  return { date: day.date, range: Math.round(Math.max(...highs) - Math.min(...lowEv.map((e) => e.level!))), lows: lowEv.map((e) => e.time) };
}

export function tideTrend(days: TideDay[]): { most: TideSpread; least: TideSpread } | null {
  const s = days.map(tideSpread).filter((x): x is TideSpread => x !== null);
  if (s.length < 3) return null;
  const most = [...s].sort((a, b) => b.range - a.range || a.date.localeCompare(b.date))[0];
  const least = [...s].sort((a, b) => a.range - b.range || a.date.localeCompare(b.date))[0];
  if (most.date === least.date) return null;
  return { most, least };
}
