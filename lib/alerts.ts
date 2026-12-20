// 알림(벨 아이콘): 앱이 이미 받는 자료로 "오늘 알아 둘 것"을 모은다. 푸시 알림은 보내지 않고, 앱 안 알림 화면에서만 보여 준다.
// 읽은 알림은 기기(localStorage)에만 표시하고 서버에 보내지 않는다.
import notices from "@/data/notices.json";
import { addDays, formatMonthDay, type Ymd } from "./date";
import type { JejuEvent } from "./events/types";
import type { WarningData } from "./sea/types";
import { interestAlerts, type Interest } from "./interests";

export type AlertTone = "risk" | "warn" | "sea" | "ok";
export interface AppAlert {
  id: string;
  tone: AlertTone;
  kind: "특보" | "예비특보" | "관심" | "배출" | "장날" | "행사";
  title: string;
  body: string;
  /** 앱 안 주소("/week") 또는 바깥 주소(https://) */
  href?: string;
}

export interface Notice {
  id: string;
  date: string;
  title: string;
  body: string;
  href?: string;
}

export const NOTICES: Notice[] = notices.items;

export interface AlertInput {
  today: Ymd;
  warnings?: WarningData | null;
  /** 오늘 낼 수 있는 배출 품목(홈 칩과 같은 것) */
  waste?: string[];
  /** 오늘 열리는 장 이름 */
  markets?: string[];
  events?: JejuEvent[];
  /** 기기에 저장한 관심 행사·오일장 */
  interests?: Interest[];
}

/** 특보 → 예비특보 → 관심 등록(하루 전·당일) → 오늘 시작·내일 시작·오늘까지 행사 → 장날 → 배출 순서 */
export function buildAlerts({ today, warnings, waste = [], markets = [], events = [], interests = [] }: AlertInput): AppAlert[] {
  const out: AppAlert[] = [];
  for (const w of warnings?.items ?? []) {
    out.push({
      id: `warn:${w.name}:${today}`,
      tone: w.level === "경보" ? "risk" : "warn",
      kind: "특보",
      title: `${w.name} 발효 중`,
      body: `${w.areas.join(", ")} · 기상청`,
      href: "/",
    });
  }
  for (const line of warnings?.preliminary ?? []) {
    out.push({ id: `pre:${line}`, tone: "warn", kind: "예비특보", title: "다가오는 특보", body: `${line} · 기상청 예비특보`, href: "/week" });
  }
  for (const f of interestAlerts(interests, today)) {
    out.push({ id: f.id, tone: f.daysLeft === 0 ? "ok" : "sea", kind: "관심", title: f.title, body: f.body, href: f.href });
  }
  const tomorrow = addDays(today, 1);
  const evAlerts: AppAlert[] = [];
  for (const e of events) {
    const when = e.start === today ? "오늘 시작" : e.start === tomorrow ? "내일 시작" : e.end === today && e.start < today ? "오늘까지" : null;
    if (!when) continue;
    evAlerts.push({
      id: `event:${e.id}:${when}`,
      tone: "sea",
      kind: "행사",
      title: `${when} · ${e.title}`,
      body: [e.kind, e.start === e.end ? formatMonthDay(e.start) : `${formatMonthDay(e.start)}~${formatMonthDay(e.end)}`, e.addr].filter(Boolean).join(" · "),
      href: e.link,
    });
  }
  out.push(...evAlerts.slice(0, 6));
  if (markets.length) {
    out.push({
      id: `market:${today}`,
      tone: "ok",
      kind: "장날",
      title: `오늘 장날 · ${markets[0]}${markets.length > 1 ? ` 외 ${markets.length - 1}곳` : ""}`,
      body: markets.join(", "),
      href: "/market",
    });
  }
  if (waste.length) {
    out.push({ id: `waste:${today}`, tone: "ok", kind: "배출", title: `오늘 배출 · ${waste.join(", ")}`, body: "클린하우스는 오후 3시부터 다음 날 오전 4시까지예요.", href: "/" });
  }
  return out;
}

// ---------- 읽음 표시(기기에만) ----------
const SEEN_KEY = "jh.alerts.seen";
const MAX_SEEN = 300;

export function readSeen(): Set<string> {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SEEN_KEY) : null;
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function markSeen(ids: string[]) {
  try {
    const seen = [...readSeen()];
    for (const id of ids) if (!seen.includes(id)) seen.push(id);
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen.slice(-MAX_SEEN)));
  } catch {
    /* 저장 못 해도 알림은 보인다 */
  }
}

/** 벨 숫자에 넣는 '중요' 알림: 특보·예비특보와 사용자가 직접 하트를 누른 관심 알림.
 *  배출·장날·행사·공지처럼 매일 반복되거나 모두에게 같은 '일상' 알림은 알림 화면에만 보이고 숫자에는 넣지 않는다. */
export const IMPORTANT_KINDS: AppAlert["kind"][] = ["특보", "예비특보", "관심"];
export const isImportant = (a: AppAlert) => IMPORTANT_KINDS.includes(a.kind);

/** 벨 숫자: 아직 안 읽은 '중요' 알림 개수(읽음 기록 jh.alerts.seen 구조는 그대로) */
export function unseenCount(alerts: AppAlert[], seen: Set<string>): number {
  return alerts.filter((a) => isImportant(a) && !seen.has(a.id)).length;
}
