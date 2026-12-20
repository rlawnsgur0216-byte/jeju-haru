// "오늘 할 일" 탭의 자동 할 일: 앱이 이미 받는 자료(특보, 배출 규칙, 날씨, 오늘 장, 관심 등록)로 오늘 할 만한 일을 행동 문장으로 만든다.
// 새 규칙을 만들지 않고, 못 받은 자료로는 줄을 만들지 않는다(지어내지 않음). 문장은 TEXT에만 둔다(고칠 때 여기만).
// 체크·숨김은 기기에만 저장한다(lib/mytodo.ts의 auto 상태).
import { formatMonthDay, addDays, type Ymd } from "./date";
import { fmtWind } from "./wind";
import { WIND_STRONG } from "./weather/types";
import type { DayView } from "./weather/dayView";
import type { Interest } from "./interests";
import { marketById, upcomingDates, marketData, type MarketFile } from "./markets";

export type AutoKind = "안전" | "배출" | "빨래" | "관심" | "장";
export interface AutoTodo {
  id: string;
  kind: AutoKind;
  text: string;
  /** 회색 작은 글씨 설명(근거) */
  note?: string;
  href?: string;
}

const WET = new Set(["rain", "sleet", "snow", "shower"]);
const day = (ymd: Ymd) => `${Number(ymd.slice(8, 10))}일`;

export const TEXT = {
  warning: "바깥 일정 다시 확인하기",
  warningNote: (names: string[]) => `${names.join("·")} 발효 중`,
  waste: (chips: string[]) => `${chips.slice(0, 3).join("·")}${chips.length > 3 ? ` 외 ${chips.length - 3}가지` : ""} 내놓기`,
  wasteNote: (today: Ymd) => `${day(today)} 오후 3시 ~ ${day(addDays(today, 1))} 오전 4시 · 클린하우스`,
  laundryIn: "빨래는 실내에서 말리기",
  laundryWetNote: (from: string | null, pop: number | null) => `비 소식${from ? ` · ${from}부터` : ""}${pop != null ? ` · 강수확률 ${pop}%` : ""}`,
  laundryWindNote: (ms: number) => `바람 ${fmtWind(ms)}m/s로 강해요`,
  laundryOut: "빨래 널기",
  laundryOutNote: (ms: number | null) => `비 소식 없음${ms != null ? ` · 바람 ${fmtWind(ms)}m/s` : ""}`,
  favEvent: (title: string) => `${title} 가 보기`,
  favEventNote: (start: Ymd, end: Ymd, today: Ymd) => (start === today ? "관심 행사 · 오늘 시작" : end === today ? "관심 행사 · 오늘까지" : `관심 행사 · ${formatMonthDay(end)}까지`),
  favMarket: (name: string) => `${name} 장 보기`,
  favMarketNote: "관심 오일장 · 오늘 장날",
  nearMarket: (name: string) => `${name} 장 구경하기`,
  nearMarketNote: (km: string) => `오늘 장날 · ${km}`,
};

export interface AutoInput {
  today: Ymd;
  /** 발효 중 특보 이름(못 받았거나 불러오는 중이면 undefined) */
  warnings?: string[];
  /** 오늘 낼 수 있는 품목(규칙이 없으면 undefined) */
  wasteChips?: string[];
  /** 오늘 날씨(못 받았으면 undefined) */
  weather?: DayView | null;
  interests?: Interest[];
  /** 고른 동네 근처(가까운 순)에서 오늘 열리는 장: 관심 등록하지 않은 것도 1곳까지 */
  nearMarkets?: { id: string; name: string; km: string }[];
  file?: MarketFile;
}

export function buildAutoTodo(i: AutoInput): AutoTodo[] {
  const out: AutoTodo[] = [];
  const file = i.file ?? marketData;
  if (i.warnings?.length) {
    const names = [...new Set(i.warnings)];
    out.push({ id: "warn", kind: "안전", text: TEXT.warning, note: TEXT.warningNote(names), href: "/alerts" });
  }
  if (i.wasteChips?.length) out.push({ id: "waste", kind: "배출", text: TEXT.waste(i.wasteChips), note: TEXT.wasteNote(i.today), href: "/map" });
  if (i.weather) {
    const v = i.weather;
    const ms = v.windMax ?? null;
    const wet = WET.has(v.cond) || !!v.wetFrom || (v.pop != null && v.pop >= 60);
    if (wet) out.push({ id: "laundry", kind: "빨래", text: TEXT.laundryIn, note: TEXT.laundryWetNote(v.wetFrom, v.pop) });
    else if (ms != null && ms >= WIND_STRONG) out.push({ id: "laundry", kind: "빨래", text: TEXT.laundryIn, note: TEXT.laundryWindNote(ms) });
    else out.push({ id: "laundry", kind: "빨래", text: TEXT.laundryOut, note: TEXT.laundryOutNote(ms) });
  }
  const favMarkets = new Set<string>();
  for (const it of i.interests ?? []) {
    if (it.kind === "event") {
      if (it.start <= i.today && i.today <= it.end) {
        out.push({ id: `fav:event:${it.id}`, kind: "관심", text: TEXT.favEvent(it.title), note: TEXT.favEventNote(it.start, it.end, i.today), href: it.link && /^https:\/\//.test(it.link) ? it.link : "/events" });
      }
    } else {
      const m = marketById(it.id, file);
      if (m && upcomingDates(m, i.today, 1)[0] === i.today) {
        favMarkets.add(m.id);
        out.push({ id: `fav:market:${m.id}`, kind: "관심", text: TEXT.favMarket(m.name), note: TEXT.favMarketNote, href: `/market/${m.id}` });
      }
    }
  }
  const near = (i.nearMarkets ?? []).find((m) => !favMarkets.has(m.id));
  if (near) out.push({ id: `market:${near.id}`, kind: "장", text: TEXT.nearMarket(near.name), note: TEXT.nearMarketNote(near.km), href: `/market/${near.id}` });
  return out;
}
