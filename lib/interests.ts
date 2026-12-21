// 관심 등록(하트): 다가올 행사·오일장을 기기(localStorage)에만 저장한다. 로그인은 필요 없다. 휴대폰 알림을 켠 기기만 "하루 전·당일" 알림 목록을 서버에 맡긴다(components/PushSettings.tsx).
// 등록한 날짜 하루 전(내일)과 당일에 앱 안 알림(벨)에 띄운다(2026-12-21 사용자 결정: 3일 전 → 하루 전).
// 휴대폰 알림을 켠 사람은 하루 전과 당일 오전에 웹 푸시도 받는다(lib/push/reminders.ts).
import { diffDays, formatMonthDay, type Ymd } from "./date";
import { marketById, upcomingDates, type MarketFile, marketData } from "./markets";

export type Interest =
  | { kind: "event"; id: string; title: string; start: Ymd; end: Ymd; link?: string; addedAt: string }
  | { kind: "market"; id: string; title: string; addedAt: string };

export const INTEREST_KEY = "jh.interests";
export const INTEREST_MAX = 100;
/** 며칠 전부터 알릴지 */
export const REMIND_DAYS = 1;

export const interestKey = (i: Pick<Interest, "kind" | "id">) => `${i.kind}:${i.id}`;

export function parseInterests(raw: string | null): Interest[] {
  try {
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.filter(
      (x): x is Interest =>
        x && typeof x.id === "string" && typeof x.title === "string" && (x.kind === "market" || (x.kind === "event" && typeof x.start === "string" && typeof x.end === "string")),
    );
  } catch {
    return [];
  }
}

/** 등록/해제 뒤 목록. 지난 행사는 정리하고 최대 100개. */
export function toggleInterest(list: Interest[], item: Interest, today: Ymd): Interest[] {
  const k = interestKey(item);
  const live = list.filter((x) => x.kind !== "event" || x.end >= today);
  if (live.some((x) => interestKey(x) === k)) return live.filter((x) => interestKey(x) !== k);
  return [...live, item].slice(-INTEREST_MAX);
}

export interface InterestAlert {
  id: string;
  title: string;
  body: string;
  href?: string;
  /** 0 = 오늘 */
  daysLeft: number;
}

const whenLabel = (d: number) => (d === 0 ? "오늘" : d === 1 ? "내일" : `D-${d}`);

/** 관심 행사·오일장 중 오늘이나 내일 시작하거나 열리는 것(가까운 순) */
export function interestAlerts(list: Interest[], today: Ymd, file: MarketFile = marketData): InterestAlert[] {
  const out: InterestAlert[] = [];
  for (const it of list) {
    if (it.kind === "event") {
      if (it.end < today) continue;
      if (it.start <= today) {
        // 이미 시작한 행사는 시작일과 마지막 날만 알린다
        const d = it.start === today ? 0 : it.end === today ? 0 : null;
        if (d === null) continue;
        const what = it.start === today ? "오늘 시작" : "오늘까지";
        out.push({ id: `fav:event:${it.id}:${today}`, title: `관심 행사 ${what} · ${it.title}`, body: `${formatMonthDay(it.start)}~${formatMonthDay(it.end)}`, href: it.link, daysLeft: 0 });
        continue;
      }
      const d = diffDays(it.start, today);
      if (d > REMIND_DAYS) continue;
      out.push({ id: `fav:event:${it.id}:${it.start}:${d}`, title: `관심 행사 ${whenLabel(d)} 시작 · ${it.title}`, body: `${formatMonthDay(it.start)} 시작`, href: it.link, daysLeft: d });
    } else {
      const m = marketById(it.id, file);
      if (!m) continue;
      const next = upcomingDates(m, today, 1)[0];
      if (!next) continue;
      const d = diffDays(next, today);
      if (d > REMIND_DAYS) continue;
      out.push({ id: `fav:market:${it.id}:${next}:${d}`, title: `관심 오일장 ${whenLabel(d)} 장날 · ${m.name}`, body: `${formatMonthDay(next)} 장날`, href: `/market/${m.id}`, daysLeft: d });
    }
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

