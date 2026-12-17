import type { Ymd } from "../date";

export interface JejuEvent {
  id: string;
  title: string;
  start: Ymd;
  end: Ymd;
  /** "제주시 ○○로 1" 같은 주소(없으면 null) */
  addr: string | null;
  tel: string | null;
  /** 한국관광공사 '대한민국 구석구석' 검색 주소 */
  link: string;
}

export interface EventsPayload {
  mode: "live" | "demo";
  /** 오늘부터 days_ahead(30)일 안에 열리거나 진행 중인 행사(시작일 순) */
  events: JejuEvent[];
  from: Ymd;
  to: Ymd;
  fetchedAt: string;
  source: { name: string; url: string; license: string };
  /** 출처 규칙: 실제 응답으로 확인 전이면 false("확인 필요") */
  verified: boolean;
  stale?: boolean;
  notice?: string;
}
