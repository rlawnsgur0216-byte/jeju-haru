export type Cond = "clear" | "mostly-cloudy" | "cloudy" | "rain" | "sleet" | "snow" | "shower" | "unknown";

export const COND_LABEL: Record<Cond, string> = {
  clear: "맑음",
  "mostly-cloudy": "구름많음",
  cloudy: "흐림",
  rain: "비",
  sleet: "비/눈",
  snow: "눈",
  shower: "소나기",
  unknown: "정보 없음",
};

export interface HourSlot {
  /** "지금" 또는 "12시" */
  label: string;
  /** "YYYY-MM-DD HH:00" */
  at: string;
  cond: Cond;
  temp: number | null;
  wind: number | null;
}

export interface DaySummary {
  date: string;
  cond: Cond;
  tmax: number | null;
  tmin: number | null;
  windMax: number | null;
  pop: number | null;
  source: "short" | "mid" | "none";
}

export interface WeatherPayload {
  mode: "live" | "demo";
  place: { id: string; name: string; nx: number; ny: number };
  now: { temp: number | null; cond: Cond; wind: number | null; observedAt: string };
  today: { tmax: number | null; tmin: number | null };
  hourly: HourSlot[];
  daily: DaySummary[];
  issued: { ncst: string | null; short: string | null; mid: string | null };
  fetchedAt: string;
  stale?: boolean;
  notice?: string;
  windNote: string;
  source: { name: string; url: string; license: string };
}

/** 바람 판단 기준(앱 자체 기준, 공식 특보 아님) */
export const WIND_STRONG = 10; // m/s 이상: 주황색 강조
export const WIND_WARN = 14; // m/s 이상: "강풍 주의" 알약 (기상청 육상 강풍주의보 기준 풍속과 같은 값)
