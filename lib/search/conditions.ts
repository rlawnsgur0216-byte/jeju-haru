// 장소 결과에 얹는 "오늘의 조건" 한 줄. 장소 종류마다 보여 줄 조건이 다르다(규칙표 CONDITION_RULES).
// 기상 자료는 그 장소에서 가장 가까운 동네(기상청 격자 대표 지점, 10km 안)의 것을 쓴다. 못 맞추면 줄을 숨긴다.
// 카카오 좌표는 화면에서 동네를 고르는 데만 쓰고 저장하지 않는다.
import { formatMonthDay, type Ymd } from "../date";
import { distanceKm, nearestPlace, type Place } from "../locations";
import { marketData, opensOn, upcomingDates, type Market } from "../markets";
import { normQuery } from "./keywords";
import { windText } from "../wind";
import type { DayView } from "../weather/dayView";
import type { TideDay, WarningData } from "../sea/types";
import { groupPreliminary, prelimCompact } from "../sea/warnText";
import kindRules from "@/data/search-place-kinds.json";

export { prelimCompact };

export type Condition = "wind" | "pop" | "warn-sea" | "warn-land" | "tide" | "market-today";
export type PlaceKind = "sea" | "mountain" | "market" | "attraction";

/** 장소 종류 → 보여 줄 조건(순서대로). 어떤 장소가 어느 종류인지는 data/search-place-kinds.json(사용자가 고칠 수 있음) */
const SHOWS: Record<PlaceKind, Condition[]> = {
  market: ["market-today"],
  sea: ["wind", "warn-sea", "tide"],
  mountain: ["wind", "pop", "warn-land"],
  attraction: ["wind", "pop", "warn-land"],
};
export const CONDITION_RULES = kindRules.kinds.map((k) => ({
  kind: k.kind as PlaceKind,
  label: k.label,
  contains: k.contains,
  endsWith: k.endsWith,
  shows: SHOWS[k.kind as PlaceKind],
}));
export const EXCLUDE_WORDS: string[] = kindRules.exclude;

const squash = (s: string) => s.replace(/\s/g, "");

/** 부속시설(주차장·화장실·샤워장·캠핑장·식당 등)인지: 분류 경로 어디에든, 또는 이름 끝에 제외 낱말 */
export function isFacility(name: string, category: string): boolean {
  const c = squash(category);
  const n = squash(name);
  return EXCLUDE_WORDS.some((w) => c.includes(w) || n.endsWith(w));
}

/** 이 장소 종류(없으면 null = 조건 줄 숨김). category는 카카오 분류 경로 전체를 넘긴다 */
export function placeKind(name: string, category: string): PlaceKind | null {
  if (isFacility(name, category)) return null;
  const c = squash(category);
  const n = squash(name);
  for (const r of CONDITION_RULES) {
    if (r.contains.some((w) => c.includes(w) || n.includes(w)) || r.endsWith.some((w) => n.endsWith(w))) return r.kind;
  }
  return null;
}

/** 기상 자료를 빌려 올 동네(10km 밖이면 null) */
export function weatherPlaceFor(lat: number | null, lng: number | null): Place | null {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const p = nearestPlace(lat, lng);
  return distanceKm(lat, lng, p.lat, p.lng) <= 10 ? p : null;
}

/** 조건 줄이 같아지는 묶음 키(종류 + 빌려 올 동네 또는 시장). 줄을 붙이지 않을 장소면 null */
export function conditionKey(name: string, category: string, lat: number | null, lng: number | null): string | null {
  const kind = placeKind(name, category);
  if (!kind) return null;
  if (kind === "market") {
    const m = marketForName(name);
    return m ? `market|${m.id}` : null;
  }
  const loc = weatherPlaceFor(lat, lng);
  return loc ? `${kind}|${loc.id}` : null;
}

/** 목록 순서대로 조건 줄을 보일지: 바로 앞에 보인 줄과 키가 같으면 숨김(같은 동네·같은 조건 반복 방지) */
export function showConditionFlags(keys: (string | null)[]): boolean[] {
  let last: string | null = null;
  return keys.map((k) => {
    if (!k) return false;
    const show = k !== last;
    last = k;
    return show;
  });
}

/** 장소 이름에 맞는 오일장(이름이 서로를 품으면) */
// 카카오 이름("세화민속오일시장", "제주시민속오일장")과 자료 이름("세화오일시장")이 조금씩 달라 민속·향토·시를 떼고 비교한다
const marketKey = (s: string) => normQuery(s).replace(/민속|향토/g, "").replace(/오일장$/, "오일시장").replace(/^제주시/, "제주");
export function marketForName(name: string): Market | null {
  const n = marketKey(name);
  if (!/오일시장/.test(n)) return null;
  return marketData.markets.find((m) => {
    const k = marketKey(m.name);
    return n === k || n.startsWith(k);
  }) ?? null;
}

const SEA_WARN = /풍랑|폭풍해일|태풍|강풍|해일/;
const LAND_WARN = /강풍|호우|대설|태풍|한파|폭염|건조/;


function warnText(w: WarningData | null, re: RegExp): string | null {
  if (!w) return null;
  const active = w.items.filter((i) => re.test(i.kind)).map((i) => `${i.name} 발효 중`);
  const pre = groupPreliminary(w.preliminary, re).map((g) => g.text);
  const all = [...new Set([...active, ...pre])];
  if (all.length === 0) return "특보 없음";
  return all.length > 2 ? `${all.slice(0, 2).join(" · ")} 외 ${all.length - 2}건` : all.join(" · ");
}

export interface ConditionInput {
  today: Ymd;
  view?: DayView | null;
  warnings?: WarningData | null;
  tide?: TideDay | null;
  market?: Market | null;
}

/** 보여 줄 조건 조각들. 자료가 없는 조각은 빼고, 다 없으면 빈 배열(줄 숨김) */
export function conditionParts(kind: PlaceKind, c: ConditionInput): string[] {
  const rule = CONDITION_RULES.find((r) => r.kind === kind)!;
  const out: string[] = [];
  for (const s of rule.shows) {
    if (s === "wind" && c.view?.windMax != null) out.push(`오늘 남은 시간 바람 최대 ${windText(c.view.windMax)}`);
    if (s === "pop" && c.view?.pop != null) out.push(`강수확률 ${c.view.pop}%`);
    if (s === "warn-sea") { const t = warnText(c.warnings ?? null, SEA_WARN); if (t) out.push(t); }
    if (s === "warn-land") { const t = warnText(c.warnings ?? null, LAND_WARN); if (t) out.push(t); }
    if (s === "tide" && c.tide) {
      const highs = c.tide.events.filter((e) => e.type === "high").map((e) => e.time);
      if (highs.length) out.push(`만조 ${highs.join("·")}`);
    }
    if (s === "market-today" && c.market) {
      if (opensOn(c.market, c.today)) out.push("오늘 장날이에요");
      else {
        const next = upcomingDates(c.market, c.today, 1)[0];
        if (next) out.push(`오늘은 장이 안 서요 · 다음 장 ${formatMonthDay(next)}`);
      }
    }
  }
  return out;
}
