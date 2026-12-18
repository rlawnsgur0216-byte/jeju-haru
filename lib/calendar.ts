// 캘린더 구독(.ics): 배출 가능 품목(날짜별), 고른 동네 근처 오일장, 관심 등록한 행사를 구글·애플 캘린더에 넣는다.
// 주소에는 동네 코드와 고른 항목(시장 ID·행사 ID)만 담는다. 이름·위치 좌표·체류 기간 같은 개인 정보는 받지 않는다.
// 배출 규칙과 장날은 data/ 파일(lib/waste, lib/markets)을 그대로 쓰고 새 규칙을 만들지 않는다.
import { addDays, type Ymd } from "./date";
import { placeById, type Place } from "./locations";
import { marketById, marketData, opensOn, sortByDistance, type Market } from "./markets";
import { wasteForDate } from "./waste";
import type { JejuEvent } from "./events/types";

export const CAL_PAST_DAYS = 3;
export const CAL_DAYS = 60;
export const CAL_MAX_MARKETS = 10;
export const CAL_MAX_EVENTS = 30;
/** 시장을 따로 고르지 않으면: 동네에서 가까운 시장(직선 15km 안) 최대 3곳 */
export const CAL_NEAR_KM = 15;
const HOST = "jeju-haru.vercel.app";
const INCLUDES = ["waste", "market", "event"] as const;
export type CalInclude = (typeof INCLUDES)[number];

export interface CalQuery {
  place: Place;
  include: CalInclude[];
  markets: Market[];
  eventIds: string[];
}

const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;

/** 주소 값 검사. 틀리면 { error } (화면에 보여 줄 한국어) */
export function parseCalQuery(sp: URLSearchParams): CalQuery | { error: string } {
  const allowed = new Set(["place", "inc", "mk", "ev"]);
  for (const k of sp.keys()) if (!allowed.has(k)) return { error: `모르는 항목이에요: ${k}` };
  const place = placeById(sp.get("place"));
  if (!place) return { error: "place에 동네 코드를 넣어 주세요(예: place=nohyeong)." };

  const incRaw = sp.get("inc");
  if (incRaw !== null && !incRaw.trim()) return { error: "inc를 비우지 말고 waste, market, event 중에서 골라 주세요." };
  const include = (incRaw ? incRaw.split(",") : ["waste", "market"]).map((s) => s.trim()).filter(Boolean);
  if (!include.length || include.some((x) => !(INCLUDES as readonly string[]).includes(x))) return { error: "inc에는 waste, market, event만 쓸 수 있어요." };

  const mkRaw = sp.get("mk");
  let markets: Market[];
  if (mkRaw) {
    const ids = [...new Set(mkRaw.split(",").filter(Boolean))];
    if (ids.length > CAL_MAX_MARKETS) return { error: `시장은 ${CAL_MAX_MARKETS}곳까지 넣을 수 있어요.` };
    const found = ids.map((id) => marketById(id));
    if (found.some((m) => !m)) return { error: "mk에 모르는 시장 코드가 있어요." };
    markets = found as Market[];
  } else {
    markets = sortByDistance(marketData.markets.map((market) => ({ market })), place)
      .filter((x) => x.km != null && x.km <= CAL_NEAR_KM)
      .slice(0, 3)
      .map((x) => x.market);
  }

  const evRaw = sp.get("ev");
  const eventIds = evRaw ? [...new Set(evRaw.split(",").filter(Boolean))] : [];
  if (eventIds.length > CAL_MAX_EVENTS) return { error: `행사는 ${CAL_MAX_EVENTS}개까지 넣을 수 있어요.` };
  if (eventIds.some((id) => !ID_RE.test(id))) return { error: "ev 값 모양이 맞지 않아요." };

  return { place, include: include as CalInclude[], markets, eventIds };
}

// ---------- iCalendar 글자 다루기 ----------
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const day = (ymd: Ymd) => ymd.replace(/-/g, "");

/** 한 줄 75바이트 넘으면 접기(RFC 5545). 한글이 중간에서 잘리지 않게 글자 단위로 자른다 */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // 이어지는 줄은 앞의 공백 1바이트
    if (bytes + b > limit) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

interface VEvent {
  uid: string;
  start: Ymd;
  /** 마지막 날(포함). 하루짜리면 start와 같다 */
  end: Ymd;
  summary: string;
  description: string;
  url?: string;
  location?: string;
}

function vevent(e: VEvent, stamp: string): string[] {
  return [
    "BEGIN:VEVENT",
    `UID:${e.uid}@${HOST}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(e.start)}`,
    `DTEND;VALUE=DATE:${day(addDays(e.end, 1))}`,
    `SUMMARY:${esc(e.summary)}`,
    `DESCRIPTION:${esc(e.description)}`,
    ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

const verifyText = (verified: boolean, last: string) => `${verified ? "확인됨" : "확인 필요"} · 마지막 확인 ${last}`;

/** 캘린더 본문 만들기. today는 서울 날짜, now는 DTSTAMP용 */
export function buildCalendar(q: CalQuery, today: Ymd, now: Date, events: JejuEvent[] = []): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const from = addDays(today, -CAL_PAST_DAYS);
  const days = Array.from({ length: CAL_PAST_DAYS + CAL_DAYS + 1 }, (_, i) => addDays(from, i));
  const list: VEvent[] = [];

  if (q.include.includes("waste")) {
    for (const d of days) {
      const w = wasteForDate(d, q.place.city);
      if (!w.rule || !w.homeAllowedChips.length) continue;
      const unv = w.unverifiedChips.length ? `\n확인 필요 품목: ${w.unverifiedChips.join(", ")}` : "";
      list.push({
        uid: `waste-${q.place.city}-${d}`,
        start: d,
        end: d,
        summary: `배출: ${w.homeAllowedChips.join("·")}`,
        description: `클린하우스 오후 3시부터 다음 날 오전 4시까지.${unv}\n${verifyText(w.rule.verified, w.rule.last_verified)}\n출처: ${w.rule.source_name} ${w.rule.source_url ?? ""}`.trim(),
        url: `https://${HOST}/`,
      });
    }
  }
  if (q.include.includes("market")) {
    for (const m of q.markets) {
      for (const d of days) {
        if (!opensOn(m, d)) continue;
        list.push({
          uid: `market-${m.id}-${d}`,
          start: d,
          end: d,
          summary: `장날: ${m.name}`,
          description: `${m.area}${m.note ? `\n${m.note}` : ""}\n${verifyText(m.verified, m.last_verified)}\n출처: ${m.source_name}${m.source_url ? ` ${m.source_url}` : ""}`,
          location: m.area,
          url: `https://${HOST}/market?d=${d}`,
        });
      }
    }
  }
  if (q.include.includes("event") && q.eventIds.length) {
    const want = new Set(q.eventIds);
    for (const e of events) {
      if (!want.has(e.id) || e.end < from) continue;
      list.push({
        uid: `event-${e.id}`,
        start: e.start,
        end: e.end < e.start ? e.start : e.end,
        summary: `행사: ${e.title}`,
        description: `${[e.kind, e.addr].filter(Boolean).join(" · ")}\n${e.linkType === "official" ? "공식 안내" : "검색 결과로 찾아보기"}: ${e.link}\n일정은 바뀔 수 있어요. 공식 안내를 확인하세요.`.trim(),
        location: e.addr ?? undefined,
        url: e.link,
      });
    }
  }

  const name = `제주 하루 · ${q.place.name}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//jeju-haru//calendar//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`,
    "X-WR-TIMEZONE:Asia/Seoul",
    "X-WR-CALDESC:제주 하루가 만든 배출·장날·관심 행사 일정. 공식 안내를 함께 확인하세요.",
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
    ...list.flatMap((e) => vevent(e, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** 구독 주소 만들기(화면용). 기본값과 같은 항목은 빼서 짧게 */
export function calendarUrl(origin: string, o: { place: string; include: CalInclude[]; markets?: string[]; events?: string[] }): string {
  const p = new URLSearchParams({ place: o.place });
  const inc = INCLUDES.filter((x) => o.include.includes(x));
  if (inc.join(",") !== "waste,market") p.set("inc", inc.join(","));
  if (o.markets?.length) p.set("mk", o.markets.slice(0, CAL_MAX_MARKETS).join(","));
  if (inc.includes("event") && o.events?.length) p.set("ev", o.events.slice(0, CAL_MAX_EVENTS).join(","));
  return `${origin}/api/calendar?${p.toString().replace(/%2C/g, ",")}`;
}
