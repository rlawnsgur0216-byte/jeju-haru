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

/** 3시간 간격 예보(오늘~모레). "내일 아침" 같은 시간대 질문에 쓴다. */
export interface TimelineSlot {
  /** "YYYY-MM-DD HH:00" */
  at: string;
  cond: Cond;
  temp: number | null;
  wind: number | null;
  pop: number | null;
}

/** 지금부터 오늘 자정까지(남은 오늘). 하루 요약(daily[0])은 이미 지난 새벽 시간까지 포함하므로, 오늘 판단은 이 값을 쓴다. */
export interface RestOfToday {
  /** 남은 시간 중 가장 높은 강수확률 */
  pop: number | null;
  /** 지금 바람과 남은 시간 예보 중 가장 센 바람 */
  windMax: number | null;
  /** 가장 센 바람이 예보된 시각("22시", 지금이면 "지금"). 시간대 줄은 3시간 간격이라 그 사이일 수 있어 따로 알려 준다 */
  windMaxAt?: string | null;
  /** 남은 시간에 비·눈이 예보된 첫 시각("15시"), 없으면 null */
  wetFrom: string | null;
}

export interface WeatherPayload {
  mode: "live" | "demo";
  place: { id: string; name: string; nx: number; ny: number };
  now: { temp: number | null; cond: Cond; wind: number | null; observedAt: string };
  today: { tmax: number | null; tmin: number | null };
  hourly: HourSlot[];
  daily: DaySummary[];
  /** 예전에 저장된 자료에는 없을 수 있다 */
  rest?: RestOfToday;
  /** 예전에 저장된 자료에는 없을 수 있다 */
  timeline?: TimelineSlot[];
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
