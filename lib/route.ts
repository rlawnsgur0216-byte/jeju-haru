// "오늘의 일정" 맨 위 추천 루트의 뼈대: 시간과 할 일 종류만 정한다(장소는 화면에서 카카오 검색으로 실시간으로 채운다).
// 날씨 판단(야외/실내), 오늘 근처 장날, 일몰 시각만 쓰고, 지나간 칸은 뺀다. AI가 지어내지 않는 규칙 기반이다.

export type RouteSearch = "oreum" | "park" | "sight" | "museum" | "museum2" | "lunch" | "cafe" | "beach" | "dinner";

/** 이동 수단(이 기기에만 저장). 자가용은 지금까지와 같은 풀코스 */
export type Transport = "car" | "transit" | "walk";
export const TRANSPORT_LABEL: Record<Transport, string> = { car: "자가용", transit: "대중교통", walk: "도보" };
export const TRANSPORT_KEY = "jh.transport";
export function parseTransport(v: string | null | undefined): Transport {
  return v === "transit" || v === "walk" ? v : "car";
}

/** 찾는 거리(m): 자가용은 종류별 기본값, 대중교통은 5km까지, 도보는 걸어갈 만한 거리 */
const WALK_M: Record<RouteSearch, number> = { oreum: 2000, park: 1500, sight: 1500, museum: 2000, museum2: 2000, lunch: 1000, cafe: 800, beach: 2500, dinner: 1000 };
export function searchRadius(search: RouteSearch, transport: Transport, base: number): number {
  if (transport === "walk") return Math.min(base, WALK_M[search]);
  if (transport === "transit") return Math.min(base, 5000);
  return base;
}

export interface RouteStop {
  /** "09:00" */
  time: string;
  minutes: number;
  title: string;
  /** 카카오에서 찾을 장소 종류. 장날 칸은 null(앱의 장터 자료) */
  search: RouteSearch | null;
  market?: { id: string; name: string; km: string };
}

const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export function planRoute(input: {
  /** 지금(한국 시각) 하루 중 분: 9시 30분 = 570 */
  nowMin: number;
  mode: "outdoor" | "indoor";
  market?: { id: string; name: string; km: string } | null;
  /** "17:31" */
  sunset?: string | null;
  transport?: Transport;
}): RouteStop[] {
  const { nowMin, mode, market, sunset, transport = "car" } = input;
  const stops: { at: number; minutes: number; title: string; search: RouteSearch | null; market?: RouteStop["market"] }[] = [];
  if (mode === "outdoor") {
    // 도보는 오름 대신 동네 공원·산책로
    stops.push(transport === "walk" ? { at: 9 * 60, minutes: 90, title: "동네 산책(공원·산책로)", search: "park" } : { at: 9 * 60, minutes: 120, title: "오름 산책", search: "oreum" });
    if (market) stops.push({ at: 11 * 60, minutes: 60, title: "오일장 구경", search: null, market });
    stops.push({ at: 12 * 60 + 30, minutes: 60, title: "점심", search: "lunch" });
    // 대중교통은 이동 시간을 넉넉히 두려고 한 곳을 줄인다
    if (transport !== "transit") stops.push({ at: 14 * 60, minutes: 90, title: "관광명소 둘러보기", search: "sight" });
    stops.push({ at: 15 * 60 + 30, minutes: 60, title: "카페에서 쉬기", search: "cafe" });
    // 노을: 일몰 40분 전 바다로(카페 끝난 뒤), 저녁은 일몰 20분 뒤나 18시 중 늦은 때
    const ss = sunset && /^\d{2}:\d{2}$/.test(sunset) ? toMin(sunset) : 17 * 60 + 30;
    const beachAt = Math.max(ss - 40, 16 * 60 + 30);
    stops.push({ at: beachAt, minutes: 60, title: sunset ? `바다 노을(일몰 ${sunset})` : "바다 산책", search: "beach" });
    stops.push({ at: Math.max(ss + 20, beachAt + 60, 18 * 60), minutes: 90, title: "저녁", search: "dinner" });
  } else {
    stops.push({ at: 10 * 60, minutes: 90, title: "박물관·전시 관람", search: "museum" });
    if (market) stops.push({ at: 11 * 60 + 30, minutes: 60, title: "오일장 구경(비 오면 짧게)", search: null, market });
    stops.push({ at: 12 * 60 + 30, minutes: 60, title: "점심", search: "lunch" });
    if (transport !== "transit") stops.push({ at: 14 * 60, minutes: 90, title: "또 다른 실내 명소", search: "museum2" });
    stops.push({ at: 15 * 60 + 30, minutes: 90, title: "카페에서 쉬기", search: "cafe" });
    stops.push({ at: 18 * 60, minutes: 90, title: "저녁", search: "dinner" });
  }
  // 이미 끝난 칸은 빼고, 지금 진행 중인 칸은 남긴다
  return stops
    .filter((s) => s.at + s.minutes > nowMin)
    .map((s) => ({ time: hm(s.at), minutes: s.minutes, title: s.title, search: s.search, ...(s.market ? { market: s.market } : {}) }));
}
