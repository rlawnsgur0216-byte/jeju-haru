// 내 제주 설정(숙소 동네·입도일·퇴도일): 이 기기(localStorage)에만 저장하고 서버로 보내지 않는다.
// 저장된 값이 깨져도 앱이 멈추지 않게, 읽을 때마다 하나씩 검사해서 틀린 값은 버린다.
import { addDays, dayOfWeek, diffDays, toValidYmd, type Ymd } from "./date";
import { placeById, type Place } from "./locations";
import { marketData, opensOn, sortByDistance, type Market } from "./markets";

export const STAY_KEY = "jh.stay";
/** 체류 기간 최대 길이(일). 1년을 넘는 입력은 오타로 본다 */
export const STAY_MAX_DAYS = 366;

export interface Stay {
  home?: string;
  arrive?: Ymd;
  depart?: Ymd;
}

export function parseStay(raw: string | null): Stay {
  try {
    const o = raw ? JSON.parse(raw) : null;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    const s: Stay = {};
    if (typeof o.home === "string" && placeById(o.home)) s.home = o.home;
    const a = toValidYmd(o.arrive);
    const d = toValidYmd(o.depart);
    if (a) s.arrive = a;
    if (d && (!a || (d >= a && diffDays(d, a) <= STAY_MAX_DAYS))) s.depart = d;
    return s;
  } catch {
    return {};
  }
}

export type StayErrors = Partial<Record<"home" | "arrive" | "depart", string>>;

/** 화면 입력 검사. 비어 있는 칸은 '설정 안 함'(모두 선택 사항). 틀리면 errors에 칸별 문장 */
export function checkStay(input: { home: string; arrive: string; depart: string }): { stay: Stay; errors: StayErrors } {
  const errors: StayErrors = {};
  const stay: Stay = {};
  if (input.home) {
    if (placeById(input.home)) stay.home = input.home;
    else errors.home = "목록에 있는 동네를 골라 주세요.";
  }
  const a = input.arrive.trim();
  const d = input.depart.trim();
  if (a) {
    const v = toValidYmd(a);
    if (v) stay.arrive = v;
    else errors.arrive = "달력에 있는 날짜를 넣어 주세요(예: 2026-12-01).";
  }
  if (d) {
    const v = toValidYmd(d);
    if (v) stay.depart = v;
    else errors.depart = "달력에 있는 날짜를 넣어 주세요(예: 2027-01-15).";
  }
  if (stay.arrive && stay.depart && !errors.arrive && !errors.depart) {
    if (stay.depart < stay.arrive) errors.depart = "퇴도일이 입도일보다 빨라요. 날짜를 확인해 주세요.";
    else if (diffDays(stay.depart, stay.arrive) > STAY_MAX_DAYS) errors.depart = `체류 기간은 ${STAY_MAX_DAYS}일까지 넣을 수 있어요.`;
  }
  return { stay, errors };
}

/** 숙소 동네에서 가장 가까운 시장(직선 15km 안). 없으면 null */
export function nearestMarket(from: Place): Market | null {
  const near = sortByDistance(marketData.markets.map((market) => ({ market })), from).find((x) => x.km != null && x.km <= 15);
  return near?.market ?? null;
}

export interface MyMonth {
  /** 입도 며칠째(오늘 포함). 입도 전이면 null */
  dayN: number | null;
  /** 입도까지 남은 날(입도 전일 때만) */
  untilArrive: number | null;
  /** 퇴도까지 남은 날(0 = 오늘 퇴도). 퇴도일이 없으면 null */
  untilDepart: number | null;
  /** 오늘부터 퇴도일까지 남은 장날 수 */
  markets: number | null;
  market: Market | null;
  /** 오늘부터 퇴도일까지 토·일이 하루라도 남은 주말 수 */
  weekends: number | null;
  ended: boolean;
}

export function myMonth(stay: Stay, today: Ymd, from: Place): MyMonth | null {
  if (!stay.arrive && !stay.depart) return null;
  const ended = !!stay.depart && stay.depart < today;
  const dayN = stay.arrive && stay.arrive <= today ? diffDays(today, stay.arrive) + 1 : null;
  const untilArrive = stay.arrive && stay.arrive > today ? diffDays(stay.arrive, today) : null;
  const untilDepart = stay.depart && !ended ? diffDays(stay.depart, today) : null;
  const market = nearestMarket(from);
  let markets: number | null = null;
  let weekends: number | null = null;
  if (stay.depart && !ended) {
    const start = stay.arrive && stay.arrive > today ? stay.arrive : today;
    const n = diffDays(stay.depart, start) + 1;
    const days = Array.from({ length: Math.max(0, n) }, (_, i) => addDays(start, i));
    markets = market ? days.filter((d) => opensOn(market, d)).length : null;
    // 주말 하나 = 그 주의 토요일 기준. 일요일만 걸쳐 있어도 한 번으로 센다
    const sats = new Set(days.filter((d) => [0, 6].includes(dayOfWeek(d))).map((d) => (dayOfWeek(d) === 0 ? addDays(d, -1) : d)));
    weekends = sats.size;
  }
  return { dayN, untilArrive, untilDepart, markets, market, weekends, ended };
}
