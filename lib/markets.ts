import { z } from "zod";
import rawMarkets from "@/data/markets.json";
import { parseYmd, daysInMonth, makeYmd, diffDays, type Ymd } from "./date";
import { PLACES, distanceKm, type Place } from "./locations";

const MarketSchema = z.object({
  id: z.string(),
  name: z.string(),
  filter_label: z.string(),
  city: z.enum(["jeju-si", "seogwipo-si"]),
  area: z.string(),
  days: z.array(z.number().int().min(0).max(9)).min(1),
  source_url: z.string().nullable(),
  source_name: z.string(),
  last_verified: z.string(),
  verified: z.boolean(),
  note: z.string().optional(),
  near_place: z.string().optional(),
  near_place_note: z.string().optional(),
});

export const MarketFileSchema = z.object({
  schema_version: z.number(),
  global_notes: z.object({ holiday: z.string(), day31: z.string() }),
  markets: z.array(MarketSchema),
});

export type Market = z.infer<typeof MarketSchema>;
export type MarketFile = z.infer<typeof MarketFileSchema>;

export const marketData: MarketFile = MarketFileSchema.parse(rawMarkets);

/** 시장이 있는 동네(앱 동네 목록 기준). 시장 주소의 읍·면·동이 목록에 있으면 그 동네, 없으면 near_place. */
export function marketHome(m: Market): Place | null {
  return PLACES.find((p) => m.area.split(/\s+/).includes(p.name)) ?? PLACES.find((p) => p.id === m.near_place) ?? null;
}

/** 고른 동네에서 시장 동네까지 대략 거리(km, 동네 대표 지점끼리 직선). 모르면 null */
export function marketDistanceKm(m: Market, from: Place): number | null {
  const h = marketHome(m);
  return h ? distanceKm(from.lat, from.lng, h.lat, h.lng) : null;
}

/** "가까운 시장" 반경(동네 대표 지점에서 직선 km). 홈·장터·숙소 동네·검색이 모두 이 값 하나를 쓴다 */
export const NEARBY_KM = 15;

/** 반경(NEARBY_KM) 안인지 */
export const isNearby = (km: number | null) => km != null && km <= NEARBY_KM;

/** 가까운 순서로 나누기: 반경 안 목록(near)과, 반경 안에 없을 때 가장 가까운 한 곳(nearest) */
export function splitNearby<T extends { market: Market }>(list: T[], from: Place): { all: (T & { km: number | null })[]; near: (T & { km: number | null })[]; nearest: (T & { km: number | null }) | null } {
  const all = sortByDistance(list, from);
  const near = all.filter((x) => isNearby(x.km));
  return { all, near, nearest: all[0] ?? null };
}

/** 가까운 순서로 정렬(거리를 모르는 시장은 뒤로) */
export function sortByDistance<T extends { market: Market }>(list: T[], from: Place): (T & { km: number | null })[] {
  return list
    .map((o) => ({ ...o, km: marketDistanceKm(o.market, from) }))
    .sort((a, b) => (a.km ?? 999) - (b.km ?? 999));
}

export function kmLabel(km: number | null): string {
  if (km == null) return "";
  return km < 1 ? "가까워요" : `약 ${Math.round(km)}km`;
}

export interface MarketOpen {
  market: Market;
  /** 31일처럼 공식 확인이 안 된 경우 true */
  uncertain: boolean;
}

/** "1일·6일장", "5일·10일장" */
export function daysLabel(m: Market): string {
  return m.days.map((d) => `${d === 0 ? 10 : d}일`).join("·") + "장";
}

/** 그 날 장이 서는지: 날짜의 끝자리로 판단. 31일은 공식 확인이 없어 장을 비워 둔다(2026-12-16 결정). */
export function opensOn(m: Market, date: Ymd): MarketOpen | null {
  const { day } = parseYmd(date);
  if (day === 31) return null;
  if (!m.days.includes(day % 10)) return null;
  return { market: m, uncertain: false };
}

export function marketsOn(date: Ymd, file: MarketFile = marketData, filterId?: string): MarketOpen[] {
  return file.markets
    .filter((m) => !filterId || m.id === filterId)
    .map((m) => opensOn(m, date))
    .filter((x): x is MarketOpen => x !== null);
}

/** 한 달 동안 날짜별 열리는 장 */
export function monthMarkets(year: number, month: number, file: MarketFile = marketData, filterId?: string) {
  const out: Record<Ymd, MarketOpen[]> = {};
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const ymd = makeYmd(year, month, d);
    out[ymd] = marketsOn(ymd, file, filterId);
  }
  return out;
}

/** 여러 날의 장(달력 한 판용) */
export function marketsOnDays(days: Ymd[], file: MarketFile = marketData, filterId?: string) {
  const out: Record<Ymd, MarketOpen[]> = {};
  for (const ymd of days) out[ymd] = marketsOn(ymd, file, filterId);
  return out;
}

/** 장날까지 남은 날 배지: 오늘 / 내일 / D-3 (지난 날은 "지난 장") */
export function dday(target: Ymd, today: Ymd): { label: string; tone: "citrus" | "sea" | "neutral" } {
  const n = diffDays(target, today);
  if (n < 0) return { label: "지난 장", tone: "neutral" };
  if (n === 0) return { label: "오늘", tone: "citrus" };
  if (n === 1) return { label: "내일", tone: "sea" };
  return { label: `D-${n}`, tone: n <= 3 ? "sea" : "neutral" };
}

/** 오늘 이후 가장 가까운 장날들 */
export function upcomingDates(m: Market, from: Ymd, count = 4): Ymd[] {
  const out: Ymd[] = [];
  const { year, month, day } = parseYmd(from);
  for (let i = 0; out.length < count && i < 62; i++) {
    const ymd = makeYmd(year, month, day + i);
    if (opensOn(m, ymd)) out.push(ymd);
  }
  return out;
}

export function marketById(id: string, file: MarketFile = marketData) {
  return file.markets.find((m) => m.id === id) ?? null;
}

/** 카카오 장소 검색 결과 중 이 시장이 맞는 것을 고른다. 이름에 "시장"이 있고(주차장·센터 등 부속 시설 제외) 주소에 시장의 동·읍·리가 들어 있어야 한다.
 *  맞는 게 없으면 null(지도를 띄우지 않고 "위치 확인 필요"를 보여 준다). */
export interface PlaceCandidate {
  place_name: string;
  address_name: string;
  category_name?: string;
}
export function matchMarketPlace<T extends PlaceCandidate>(m: Market, candidates: T[]): T | null {
  const areaTokens = m.area.split(/\s+/).filter(Boolean);
  const town = areaTokens[areaTokens.length - 1];
  const city = areaTokens[0];
  return (
    candidates.find(
      (c) => /시장|오일장/.test(c.place_name) && !/주차장|충전소|센터|정류장/.test(c.place_name) && c.address_name.includes(town) && c.address_name.includes(city),
    ) ?? null
  );
}
