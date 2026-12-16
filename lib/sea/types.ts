// "바다·하늘" 자료(특보, 미세먼지, 섬 배편, 일출·일몰, 물때) 화면용 형태.

export interface SourceInfo {
  name: string;
  url: string;
  license: string;
}

/** 자료 하나의 상태. live=실제, demo=키 없음·승인 전(화면에 "데모"), stale=실패해서 마지막 값, error=값 없음 */
export interface Part<T> {
  status: "live" | "demo" | "stale" | "error";
  data: T | null;
  /** 이 자료를 받은 시각(ISO) */
  fetchedAt: string | null;
  notice?: string;
  source: SourceInfo;
  verified: boolean;
}

export interface Warning {
  /** "강풍주의보" */
  name: string;
  kind: string; // "강풍"
  level: "주의보" | "경보";
  /** 제주에 해당하는 구역 글자 그대로 */
  areas: string[];
}
export interface WarningData {
  /** 특보현황 발표 시각 "YYYY-MM-DD HH:MM" */
  issuedAt: string | null;
  /** 발효 현황 시각 */
  effectiveAt: string | null;
  items: Warning[];
  /** 제주가 들어간 예비특보 줄 */
  preliminary: string[];
}

export type AirGrade = "좋음" | "보통" | "나쁨" | "매우나쁨";
export interface AirData {
  station: string;
  dataTime: string | null;
  pm10: { value: number | null; grade: AirGrade | null };
  pm25: { value: number | null; grade: AirGrade | null };
  /** 둘 중 나쁜 쪽 */
  worst: AirGrade | null;
}

export interface FerrySailing {
  time: string | null; // "08:30"
  ship: string;
  route: string;
  status: string; // 응답의 운항상태명 그대로
  blocked: boolean;
  reason?: string | null;
}
export interface FerryIsland {
  id: string;
  name: string;
  /** ok=운항, partial=일부 통제, blocked=전부 통제, none=오늘 자료 없음 */
  summary: "ok" | "partial" | "blocked" | "none";
  sailings: FerrySailing[];
  reason: string | null;
}
export interface FerryData {
  date: string;
  islands: FerryIsland[];
}

export interface SunDay {
  date: string;
  sunrise: string | null; // "07:31"
  sunset: string | null;
}

export interface TideEvent {
  time: string; // "04:31"
  type: "high" | "low";
  level: number | null; // cm
}
export interface TideDay {
  date: string;
  events: TideEvent[];
}
export interface TideData {
  station: string;
  code: string;
  days: TideDay[];
}

export interface SeaPayload {
  place: { id: string; name: string };
  warnings: Part<WarningData>;
  air: Part<AirData>;
  ferry: Part<FerryData>;
  sun: Part<SunDay[]>;
  tide: Part<TideData>;
  /** 해·물때 위치가 동네 대표 지점(기상청 격자 목록 좌표) 기준인지 */
  basisNote: string;
}
