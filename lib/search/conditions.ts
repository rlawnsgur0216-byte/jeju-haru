// 장소 결과에 얹는 "오늘의 조건" 한 줄. 장소 종류마다 보여 줄 조건이 다르다(규칙표 CONDITION_RULES).
// 기상 자료는 그 장소에서 가장 가까운 동네(기상청 격자 대표 지점, 10km 안)의 것을 쓴다. 못 맞추면 줄을 숨긴다.
// 카카오 좌표는 화면에서 동네를 고르는 데만 쓰고 저장하지 않는다.
import { formatMonthDay, type Ymd } from "../date";
import { distanceKm, nearestPlace, type Place } from "../locations";
import { marketData, opensOn, upcomingDates, type Market } from "../markets";
import { normQuery } from "./keywords";
import type { DayView } from "../weather/dayView";
import type { TideDay, WarningData } from "../sea/types";

export type Condition = "wind" | "pop" | "warn-sea" | "warn-land" | "tide" | "market-today";
export type PlaceKind = "sea" | "mountain" | "market";

/** 장소 종류 → 보여 줄 조건(순서대로). 카카오 분류 이름과 장소 이름을 함께 본다 */
export const CONDITION_RULES: { kind: PlaceKind; label: string; test: RegExp; shows: Condition[] }[] = [
  { kind: "market", label: "시장", test: /오일장|오일시장|민속시장|전통시장/, shows: ["market-today"] },
  { kind: "sea", label: "바다·해안", test: /해수욕장|해변|해안|포구|항구|항$|방파제|등대|선착장|갯바위|낚시|바다|해녀|해양/, shows: ["wind", "warn-sea", "tide"] },
  { kind: "mountain", label: "오름·산·숲", test: /오름|한라산|산$|봉$|휴양림|숲|둘레길|올레|곶자왈|등산|트레킹/, shows: ["wind", "pop", "warn-land"] },
];

/** 이 장소 종류(없으면 null = 조건 줄 숨김) */
export function placeKind(name: string, category: string): PlaceKind | null {
  for (const r of CONDITION_RULES) if (r.test.test(category) || r.test.test(name)) return r.kind;
  return null;
}

/** 기상 자료를 빌려 올 동네(10km 밖이면 null) */
export function weatherPlaceFor(lat: number | null, lng: number | null): Place | null {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const p = nearestPlace(lat, lng);
  return distanceKm(lat, lng, p.lat, p.lng) <= 10 ? p : null;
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

/** "풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 구역" → "풍랑 예비특보(19일 새벽)" */
export function prelimCompact(line: string): string {
  const m = /^(\S+)\s*예비특보\s*·\s*(\d+)월\s*(\d+)일\s*([가-힣]+)?/.exec(line);
  return m ? `${m[1]} 예비특보(${m[3]}일${m[4] ? ` ${m[4]}` : ""})` : line.split(":")[0].trim();
}

function warnText(w: WarningData | null, re: RegExp): string | null {
  if (!w) return null;
  const active = w.items.filter((i) => re.test(i.kind)).map((i) => `${i.name} 발효 중`);
  // 같은 종류 예비특보는 한 덩어리로: "풍랑 예비특보(19일 새벽·오전)"
  const groups = new Map<string, string[]>();
  for (const l of w.preliminary.filter((x) => re.test(x))) {
    const m = /^(.+ 예비특보)\((.+)\)$/.exec(prelimCompact(l));
    const [k, when] = m ? [m[1], m[2]] : [prelimCompact(l), ""];
    const list = groups.get(k) ?? [];
    if (when && !list.includes(when)) list.push(when);
    groups.set(k, list);
  }
  const pre = [...groups].map(([k, whens]) => (whens.length ? `${k}(${whens.map((x, i) => (i === 0 ? x : x.replace(/^\d+일\s*/, ""))).join("·")})` : k));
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
    if (s === "wind" && c.view?.windMax != null) out.push(`오늘 바람 최대 ${Math.round(c.view.windMax)}m/s`);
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
