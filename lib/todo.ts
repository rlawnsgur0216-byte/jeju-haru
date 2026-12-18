// 홈 맨 위 "오늘 할 일 · 조심할 일" 카드. 앱이 이미 받는 자료(특보, 배출 규칙, 날씨, 장날, 행사)로만 계산하고 새 규칙을 만들지 않는다.
// 우선순위: 안전(특보 → 예비특보) > 배출 > 바람·빨래 > 장날 > 행사. 최대 4줄.
// 자료를 못 받았으면 "확인 못 했어요"라고 그대로 말한다. 문장은 아래 TEXT에만 둔다(고칠 때 여기만).
import { addDays, type Ymd } from "./date";
import { groupPreliminary, prelimParts } from "./sea/warnText";
import { describeWind, fmtWind } from "./wind";
import { WIND_STRONG } from "./weather/types";
import type { WarningData } from "./sea/types";
import type { DayView } from "./weather/dayView";

export type TodoKind = "특보" | "예비특보" | "배출" | "날씨" | "장날" | "행사";
export interface TodoLine {
  id: string;
  kind: TodoKind;
  tone: "risk" | "warn" | "sea" | "ok" | "muted";
  text: string;
  href?: string;
}

export const MAX_TODO = 4;
const ORDER: TodoKind[] = ["특보", "예비특보", "배출", "날씨", "장날", "행사"];
const WET = new Set(["rain", "sleet", "snow", "shower"]);

/** 문장 틀(한 곳에 모음) */
export const TEXT = {
  warning: (names: string[]) => `${names.join("·")} 발효 중 · 바깥 일정 조심하세요`,
  warningUnknown: "특보를 확인 못 했어요 · 기상청 안내를 확인하세요",
  preliminary: (kind: string, when: string) => `${when} ${kind}`,
  wasteBefore: (chips: string[]) => `오늘 오후 3시부터 ${chips.join("·")} 배출`,
  wasteOpen: (chips: string[]) => `지금 ${chips.join("·")} 배출 가능 · 다음 날 오전 4시까지`,
  wasteOvernight: (chips: string[]) => `오전 4시까지 ${chips.join("·")} 배출 가능(어제 요일 기준)`,
  wasteUnknown: "오늘 배출 규칙을 확인 못 했어요 · 확인 필요",
  windWet: (ms: number | null) => `오늘 비 소식${ms != null ? ` · 바람 ${fmtWind(ms)}m/s` : ""}: 빨래는 실내 건조 추천`,
  windStrong: (ms: number) => `오늘 바람 ${fmtWind(ms)}m/s로 강해요: 빨래는 실내 건조 추천`,
  windOk: (ms: number) => `오늘 바람 ${fmtWind(ms)}m/s, 비 소식 없음: 빨래 널기 괜찮아요`,
  weatherUnknown: "오늘 날씨를 확인 못 했어요",
  weatherStale: (t: string) => ` (마지막 확인 ${t})`,
  market: (names: string[]) => (names.length > 1 ? `${names[0]} 외 ${names.length - 1}곳이 열려요` : `${names[0]}이 열려요`),
  event: (when: string, title: string) => `${when} · ${title}`,
};

export interface TodoInput {
  today: Ymd;
  /** null = 특보 자료를 못 받음, undefined = 아직 불러오는 중(줄을 만들지 않음) */
  warnings?: WarningData | null;
  waste?: { status: "before-open" | "open" | "open-overnight"; chips: string[] } | null;
  /** null = 날씨를 못 받음 */
  weather?: { view: DayView | null; staleAt?: string | null } | null;
  /** 오늘 열리는 장(가까운 순) */
  markets?: string[];
  events?: { title: string; start: Ymd; end: Ymd }[];
}

/** 예비특보 날짜를 오늘 기준 말로: "19일 오전" → "내일 오전" */
export function relWhen(when: string, today: Ymd): string {
  const m = /^(\d+)일\s*(.*)$/.exec(when);
  if (!m) return when;
  const d = Number(m[1]);
  const t = Number(today.slice(8, 10));
  const tm = Number(addDays(today, 1).slice(8, 10));
  const day = d === t ? "오늘" : d === tm ? "내일" : `${d}일`;
  return `${day}${m[2] ? ` ${m[2]}` : ""}`;
}

export function buildTodo(i: TodoInput): TodoLine[] {
  const out: TodoLine[] = [];
  // 안전
  if (i.warnings === null) out.push({ id: "warn:unknown", kind: "특보", tone: "muted", text: TEXT.warningUnknown, href: "/alerts" });
  else if (i.warnings) {
    const active = i.warnings.items;
    if (active.length) {
      out.push({ id: "warn:active", kind: "특보", tone: active.some((w) => w.level === "경보") ? "risk" : "warn", text: TEXT.warning([...new Set(active.map((w) => w.name))]), href: "/alerts" });
    }
    for (const g of groupPreliminary(i.warnings.preliminary)) {
      const when = g.whens.length ? g.whens.map((w, k) => (k === 0 ? relWhen(w, i.today) : w.replace(/^\d+일\s*/, ""))).join("·") : "";
      out.push({ id: `pre:${g.text}`, kind: "예비특보", tone: "warn", text: when ? TEXT.preliminary(g.kind, when) : g.kind, href: "/alerts" });
    }
  }
  // 배출
  if (i.waste === null) out.push({ id: "waste:unknown", kind: "배출", tone: "muted", text: TEXT.wasteUnknown, href: "/" });
  else if (i.waste && i.waste.chips.length) {
    const chips = i.waste.chips.slice(0, 3);
    const t = i.waste.status === "open" ? TEXT.wasteOpen(chips) : i.waste.status === "open-overnight" ? TEXT.wasteOvernight(chips) : TEXT.wasteBefore(chips);
    out.push({ id: "waste", kind: "배출", tone: "ok", text: t, href: "/map" });
  }
  // 바람·빨래
  if (i.weather === null) out.push({ id: "weather:unknown", kind: "날씨", tone: "muted", text: TEXT.weatherUnknown });
  else if (i.weather?.view) {
    const v = i.weather.view;
    const ms = describeWind(v.windMax)?.ms ?? null;
    const wet = WET.has(v.cond) || !!v.wetFrom || (v.pop != null && v.pop >= 60);
    let text = wet ? TEXT.windWet(ms) : ms != null && ms >= WIND_STRONG ? TEXT.windStrong(ms) : ms != null ? TEXT.windOk(ms) : null;
    if (text) {
      if (i.weather.staleAt) text += TEXT.weatherStale(i.weather.staleAt);
      out.push({ id: "weather", kind: "날씨", tone: wet || (ms != null && ms >= WIND_STRONG) ? "warn" : "sea", text });
    }
  }
  // 장날
  if (i.markets?.length) out.push({ id: "market", kind: "장날", tone: "ok", text: TEXT.market(i.markets), href: "/market" });
  // 행사: 오늘 시작·오늘까지
  for (const e of i.events ?? []) {
    const when = e.start === i.today ? "오늘 시작" : e.end === i.today && e.start < i.today ? "오늘까지" : null;
    if (when) out.push({ id: `event:${e.title}`, kind: "행사", tone: "sea", text: TEXT.event(when, e.title), href: "/events" });
  }
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).slice(0, MAX_TODO);
}

/** 예비특보를 날짜·종류별로 한 줄: "내일 풍랑 예비특보 · 새벽 남서쪽 먼바다, 오전 서부 앞바다" */
export function prelimSummary(lines: string[], today: Ymd): string[] {
  const groups = new Map<string, string[]>();
  for (const l of lines) {
    const x = prelimParts(l);
    const [day, ...rest] = (x.when ? relWhen(x.when, today) : "").split(" ");
    const key = [day, x.kind].filter(Boolean).join(" ");
    const part = [rest.join(" "), x.area].filter(Boolean).join(" ");
    const list = groups.get(key) ?? [];
    if (part && !list.includes(part)) list.push(part);
    groups.set(key, list);
  }
  return [...groups].map(([k, v]) => (v.length ? `${k} · ${v.join(", ")}` : k));
}
