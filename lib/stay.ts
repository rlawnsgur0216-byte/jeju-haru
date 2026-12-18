// 내 제주 설정(숙소 동네·입도일·퇴도일): 이 기기(localStorage)에만 저장하고 서버로 보내지 않는다.
// 저장된 값이 깨져도 앱이 멈추지 않게, 읽을 때마다 하나씩 검사해서 틀린 값은 버린다.
import { addDays, dayOfWeek, diffDays, kst, makeYmd, parseYmd, toValidYmd, type Ymd } from "./date";
import { placeById, type Place } from "./locations";
import { marketData, opensOn, splitNearby, type Market } from "./markets";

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

/** n년 뒤(앞) 같은 날. 2월 29일은 2월 28일로 */
export function shiftYear(ymd: Ymd, n: number): Ymd {
  const { year, month, day } = parseYmd(ymd);
  const y = year + n;
  const last = new Date(Date.UTC(y, month, 0)).getUTCDate();
  return makeYmd(y, month, Math.min(day, last));
}

/** 날짜 칸에 넣을 수 있는 범위: 입도일은 오늘 기준 1년 전~1년 뒤, 퇴도일은 입도일~입도일+1년(입도일이 없으면 오늘 1년 전~2년 뒤) */
export function stayBounds(today: Ymd, arrive?: Ymd | null) {
  const arriveMin = shiftYear(today, -1);
  const arriveMax = shiftYear(today, 1);
  return arrive ? { arriveMin, arriveMax, departMin: arrive, departMax: shiftYear(arrive, 1) } : { arriveMin, arriveMax, departMin: arriveMin, departMax: shiftYear(today, 2) };
}

/** 화면 입력 검사. 비어 있는 칸은 '설정 안 함'(모두 선택 사항). 틀리면 errors에 칸별 문장.
 *  arriveBad·departBad: 브라우저 날짜 칸이 값을 못 알아들은 경우(연도를 다 안 넣었거나 0001년처럼 읽을 수 없는 값) */
export function checkStay(input: { home: string; arrive: string; depart: string; arriveBad?: boolean; departBad?: boolean }, today: Ymd = kst().ymd): { stay: Stay; errors: StayErrors } {
  const errors: StayErrors = {};
  const stay: Stay = {};
  if (input.home) {
    if (placeById(input.home)) stay.home = input.home;
    else errors.home = "목록에 있는 동네를 골라 주세요.";
  }
  const a = input.arrive.trim();
  const d = input.depart.trim();
  const b0 = stayBounds(today);
  if (input.arriveBad && !a) errors.arrive = "입도일을 읽을 수 없어요. 연·월·일을 끝까지 넣어 주세요(예: 2026-12-01).";
  else if (a) {
    const v = toValidYmd(a);
    if (!v && /^\d{4}-\d{2}-\d{2}$/.test(a) && (a < "2000" || a > "2101")) errors.arrive = `입도일은 오늘 기준 1년 전부터 1년 뒤까지(${b0.arriveMin} ~ ${b0.arriveMax}) 넣을 수 있어요.`;
    else if (!v) errors.arrive = "달력에 있는 날짜를 넣어 주세요(예: 2026-12-01).";
    else if (v < b0.arriveMin || v > b0.arriveMax) errors.arrive = `입도일은 오늘 기준 1년 전부터 1년 뒤까지(${b0.arriveMin} ~ ${b0.arriveMax}) 넣을 수 있어요.`;
    else stay.arrive = v;
  }
  const b = stayBounds(today, stay.arrive);
  if (input.departBad && !d) errors.depart = "퇴도일을 읽을 수 없어요. 연·월·일을 끝까지 넣어 주세요(예: 2027-01-15).";
  else if (d) {
    const v = toValidYmd(d);
    if (!v && /^\d{4}-\d{2}-\d{2}$/.test(d) && (d < "2000" || d > "2101")) errors.depart = stay.arrive ? `퇴도일은 입도일부터 1년 안(${b.departMax}까지)으로 넣어 주세요.` : `퇴도일은 ${b.departMin} ~ ${b.departMax} 사이로 넣어 주세요.`;
    else if (!v) errors.depart = "달력에 있는 날짜를 넣어 주세요(예: 2027-01-15).";
    else if (stay.arrive && v < stay.arrive) errors.depart = "퇴도일이 입도일보다 빨라요. 날짜를 확인해 주세요.";
    else if (stay.arrive && v > b.departMax) errors.depart = `퇴도일은 입도일부터 1년 안(${b.departMax}까지)으로 넣어 주세요.`;
    else if (!stay.arrive && !errors.arrive && (v < b.departMin || v > b.departMax)) errors.depart = `퇴도일은 ${b.departMin} ~ ${b.departMax} 사이로 넣어 주세요.`;
    else if (!errors.arrive) stay.depart = v;
  }
  if (stay.arrive && stay.depart && diffDays(stay.depart, stay.arrive) > STAY_MAX_DAYS) errors.depart = `체류 기간은 ${STAY_MAX_DAYS}일까지 넣을 수 있어요.`;
  return { stay, errors };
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
