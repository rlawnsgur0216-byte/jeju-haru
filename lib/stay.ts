// 내 제주 설정(숙소 동네·입도일): 이 기기(localStorage)에만 저장하고 서버로 보내지 않는다.
// 퇴도일은 받지 않는다(2026-12-18 사용자 결정: 한 달 살러 왔다가 더 머무는 사람이 많아서). 예전에 저장한 퇴도일은 읽을 때 버린다.
// 저장된 값이 깨져도 앱이 멈추지 않게, 읽을 때마다 하나씩 검사해서 틀린 값은 버린다.
import { addDays, diffDays, kst, makeYmd, parseYmd, toValidYmd, type Ymd } from "./date";
import { placeById, type Place } from "./locations";
import { marketData, opensOn, splitNearby, type Market } from "./markets";

export const STAY_KEY = "jh.stay";
/** 입도일로 넣을 수 있는 가장 이른 날. 오래 산 도민도 넣을 수 있게 넉넉히 두고, 0001년 같은 오타만 막는다 */
export const ARRIVE_MIN: Ymd = "1950-01-01";
const ARRIVE_MIN_YEAR = 1950;
/** '내 제주살이' 카드에서 장날을 세는 기간(오늘부터 며칠) */
export const MONTH_AHEAD_DAYS = 30;

export interface Stay {
  home?: string;
  arrive?: Ymd;
}

export function parseStay(raw: string | null): Stay {
  try {
    const o = raw ? JSON.parse(raw) : null;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const s: Stay = {};
    if (typeof o.home === "string" && placeById(o.home)) s.home = o.home;
    const a = toValidYmd(o.arrive, ARRIVE_MIN_YEAR);
    if (a && a >= ARRIVE_MIN) s.arrive = a;
    return s;
  } catch {
    return {};
  }
}

export type StayErrors = Partial<Record<"home" | "arrive", string>>;

/** n년 뒤(앞) 같은 날. 2월 29일은 2월 28일로 */
export function shiftYear(ymd: Ymd, n: number): Ymd {
  const { year, month, day } = parseYmd(ymd);
  const y = year + n;
  const last = new Date(Date.UTC(y, month, 0)).getUTCDate();
  return makeYmd(y, month, Math.min(day, last));
}

/** 입도일 칸에 넣을 수 있는 범위: 1950-01-01부터 오늘 기준 1년 뒤(앞으로 올 날)까지 */
export function stayBounds(today: Ymd) {
  return { arriveMin: ARRIVE_MIN, arriveMax: shiftYear(today, 1) };
}

/** 화면 입력 검사. 비어 있는 칸은 '설정 안 함'(모두 선택 사항). 틀리면 errors에 칸별 문장.
 *  arriveBad: 브라우저 날짜 칸이 값을 못 알아들은 경우(연도를 다 안 넣었거나 0001년처럼 읽을 수 없는 값) */
export function checkStay(input: { home: string; arrive: string; arriveBad?: boolean }, today: Ymd = kst().ymd): { stay: Stay; errors: StayErrors } {
  const errors: StayErrors = {};
  const stay: Stay = {};
  if (input.home) {
    if (placeById(input.home)) stay.home = input.home;
    else errors.home = "목록에 있는 동네를 골라 주세요.";
  }
  const a = input.arrive.trim();
  const b = stayBounds(today);
  const range = `입도일은 ${b.arriveMin}부터 ${b.arriveMax}까지 넣을 수 있어요.`;
  if (input.arriveBad && !a) errors.arrive = "입도일을 읽을 수 없어요. 연·월·일을 끝까지 넣어 주세요(예: 2026-12-01).";
  else if (a) {
    const v = toValidYmd(a, ARRIVE_MIN_YEAR);
    if (!v && /^\d{4}-\d{2}-\d{2}$/.test(a) && (a < ARRIVE_MIN || a > "2101")) errors.arrive = range;
    else if (!v) errors.arrive = "달력에 있는 날짜를 넣어 주세요(예: 2026-12-01).";
    else if (v < b.arriveMin || v > b.arriveMax) errors.arrive = range;
    else stay.arrive = v;
  }
  return { stay, errors };
}

/** 글에 붙이는 제주살이 경력(대략만): 1~30일 "N일째", 1년 안 "N개월째", 그 뒤 "N년째". 입도 전이거나 입도일이 없으면 null.
 *  정확한 입도일은 서버로 보내지 않으려고 이렇게 뭉뚱그린 문구만 글에 저장한다. */
export function careerLabel(arrive: Ymd | undefined, today: Ymd): string | null {
  if (!arrive || arrive > today) return null;
  const days = diffDays(today, arrive) + 1;
  if (days <= 30) return `제주살이 ${days}일째`;
  if (days <= 365) return `제주살이 ${Math.min(12, Math.floor((days - 1) / 30) + 1)}개월째`;
  return `제주살이 ${Math.floor((days - 1) / 365) + 1}년째`;
}

/** 숙소 동네에서 가장 가까운 시장(반경 NEARBY_KM 안). 없으면 null */
export function nearestMarket(from: Place): Market | null {
  return splitNearby(marketData.markets.map((market) => ({ market })), from).near[0]?.market ?? null;
}

export interface MyMonth {
  /** 입도 며칠째(오늘 포함). 입도 전이면 null */
  dayN: number | null;
  /** 입도까지 남은 날(입도 전일 때만) */
  untilArrive: number | null;
  /** 글에 붙는 것과 같은 경력 문구 */
  career: string | null;
  /** 오늘(입도 전이면 입도일)부터 MONTH_AHEAD_DAYS일 동안 가까운 시장 장날 수 */
  markets: number | null;
  market: Market | null;
}

export function myMonth(stay: Stay, today: Ymd, from: Place): MyMonth | null {
  if (!stay.arrive) return null;
  const dayN = stay.arrive <= today ? diffDays(today, stay.arrive) + 1 : null;
  const untilArrive = stay.arrive > today ? diffDays(stay.arrive, today) : null;
  const market = nearestMarket(from);
  const start = stay.arrive > today ? stay.arrive : today;
  const markets = market ? Array.from({ length: MONTH_AHEAD_DAYS }, (_, i) => addDays(start, i)).filter((d) => opensOn(market, d)).length : null;
  return { dayN, untilArrive, career: careerLabel(stay.arrive, today), markets, market };
}
