import type { Ymd } from "../date";

export interface JejuEvent {
  id: string;
  title: string;
  start: Ymd;
  end: Ymd;
  /** "제주시 ○○로 1" 같은 주소(없으면 null) */
  addr: string | null;
  tel: string | null;
  /** 자세히 보기 주소 */
  link: string;
  /** link가 행사 공식 홈페이지·상세 주소면 official, 없어서 검색 결과로 대신하면 search */
  linkType?: "official" | "search";
  /** 어느 출처에서 왔는지(합칠 때 표시용): tour 관광공사, culture 문화정보원, kopis 공연예술통합전산망, curated 직접 정리 */
  origin?: "tour" | "culture" | "kopis" | "curated";
  /** 직접 정리한 항목만: 공식 확인 여부(false면 화면에 '확인 필요') */
  verified?: boolean;
  /** 공연·전시 같은 분류(문화정보 자료만, 관광공사 행사는 비움) */
  kind?: string;
  /** 대표 이미지(포스터·사진) 주소. 없으면 화면에 빈 칸 */
  image?: string | null;
  /** 이미지 출처 표시("한국관광공사", "비짓제주" 등) */
  imageCredit?: string;
}

export interface EventsPayload {
  mode: "live" | "demo";
  /** 오늘부터 days_ahead(60)일 안에 열리거나 진행 중인 행사(시작일 순) */
  events: JejuEvent[];
  from: Ymd;
  to: Ymd;
  fetchedAt: string;
  source: { name: string; url: string; license: string };
  /** 출처 규칙: 실제 응답으로 확인 전이면 false("확인 필요") */
  verified: boolean;
  stale?: boolean;
  notice?: string;
  /** 함께 받은 다른 출처(공연·전시). pending = 활용신청 승인 전 */
  extra?: { name: string; url: string; status: "live" | "pending" | "error" | "stale"; count: number; verified: boolean; fetchedAt?: string; /** 줄 앞 이름(없으면 "공연·전시") */ label?: string; /** 받았을 때 보일 문장(없으면 "n개 함께 보여요") */ liveText?: string }[];
}
