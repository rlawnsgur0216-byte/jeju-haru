// 캘린더 구독(.ics): 하트(관심)를 누른 시장의 장날만 넣는다. 배출 일정은 넣지 않는다(2026-12-18 사용자 결정).
// 행사는 구독이 아니라 행사마다 "캘린더에 추가"(eventIcs·googleEventUrl)로 넣는다.
// 주소에는 시장 코드만 담는다. 이름·위치 좌표·체류 기간·동네 같은 개인 정보는 받지 않는다.
// 장날은 data/ 파일(lib/markets)을 그대로 쓰고 새 규칙을 만들지 않는다. 지난 날짜는 넣지 않는다.
import { addDays, type Ymd } from "./date";
import { placeById } from "./locations";
import { marketById, opensOn, type Market } from "./markets";
import type { JejuEvent } from "./events/types";
import { SITE_HOST } from "./site";

export const CAL_DAYS = 60;
export const CAL_MAX_MARKETS = 10;
export const CAL_MAX_EVENTS = 30;
const HOST = SITE_HOST;
/** 예전 주소 호환: inc에 쓸 수 있던 값. waste는 조용히 무시한다 */
const OLD_INCLUDES = ["waste", "market", "event"];

export interface CalQuery {
  markets: Market[];
  /** 예전에 만든 구독 주소(ev=)만: 그때 넣은 관심 행사. 새 주소에는 없다 */
  eventIds: string[];
}

const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;

/** 주소 값 검사. 틀리면 { error } (화면에 보여 줄 한국어).
 *  새 주소: ?markets=jungmun,jeju. 예전 주소(place=, inc=, mk=, ev=)도 받아서 같은 방식으로 처리한다 */
export function parseCalQuery(sp: URLSearchParams): CalQuery | { error: string } {
  const allowed = new Set(["markets", "place", "inc", "mk", "ev"]);
  for (const k of sp.keys()) if (!allowed.has(k)) return { error: `모르는 항목이에요: ${k}` };
  // place는 예전 주소 호환으로만 받는다(이제 쓰지 않음). 값이 있으면 모양만 검사
  if (sp.get("place") && !placeById(sp.get("place"))) return { error: "place 값이 맞지 않아요." };

  const incRaw = sp.get("inc");
  if (incRaw !== null) {
    const inc = incRaw.split(",").map((s) => s.trim()).filter(Boolean);
    if (inc.some((x) => !OLD_INCLUDES.includes(x))) return { error: "inc에는 market, event만 쓸 수 있어요(waste는 더 이상 넣지 않아요)." };
  }

  const raw = [sp.get("markets"), sp.get("mk")].filter((x): x is string => x != null).join(",");
  const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
  if (ids.length > CAL_MAX_MARKETS) return { error: `시장은 ${CAL_MAX_MARKETS}곳까지 넣을 수 있어요.` };
  const found = ids.map((id) => marketById(id));
  if (found.some((m) => !m)) return { error: "markets에 모르는 시장 코드가 있어요." };

  const evRaw = sp.get("ev");
  const eventIds = evRaw ? [...new Set(evRaw.split(",").filter(Boolean))] : [];
  if (eventIds.length > CAL_MAX_EVENTS) return { error: `행사는 ${CAL_MAX_EVENTS}개까지 넣을 수 있어요.` };
  if (eventIds.some((id) => !ID_RE.test(id))) return { error: "ev 값 모양이 맞지 않아요." };

  return { markets: found as Market[], eventIds };
}

/** 행사 기간을 캘린더용으로: 이미 시작한 행사는 오늘부터 끝나는 날까지. 끝났으면 null */
export function eventSpan(e: Pick<JejuEvent, "start" | "end">, today: Ymd): { start: Ymd; end: Ymd } | null {
  const end = e.end < e.start ? e.start : e.end;
  if (end < today) return null;
  return { start: e.start < today ? today : e.start, end };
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
const stampOf = (now: Date) => now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function eventVEvent(e: JejuEvent, span: { start: Ymd; end: Ymd }): VEvent {
  return {
    uid: `event-${e.id}`,
    start: span.start,
    end: span.end,
    summary: `행사: ${e.title}`,
    description: `${[e.kind, e.addr].filter(Boolean).join(" · ")}\n${e.linkType === "official" ? "공식 안내" : "검색 결과로 찾아보기"}: ${e.link}\n일정은 바뀔 수 있어요. 공식 안내를 확인하세요.`.trim(),
    location: e.addr ?? undefined,
    url: e.link,
  };
}

function wrapCalendar(name: string, desc: string, events: VEvent[], stamp: string, subscription: boolean): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//jeju-haru//calendar//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`,
    "X-WR-TIMEZONE:Asia/Seoul",
    `X-WR-CALDESC:${esc(desc)}`,
    ...(subscription ? ["REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H"] : []),
    ...events.flatMap((e) => vevent(e, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** 행사 하나를 캘린더 파일(.ics)로: "캘린더에 추가" 버튼용. 쓰는 칸은 title·start·end·addr·link뿐 */
export function eventIcs(e: JejuEvent, today: Ymd, now: Date): string | null {
  const span = eventSpan(e, today);
  if (!span) return null;
  return wrapCalendar(`제주 하루 · ${e.title}`, "제주 하루에서 추가한 행사. 일정은 바뀔 수 있으니 공식 안내를 확인하세요.", [eventVEvent(e, span)], stampOf(now), false);
}

/** 구글 캘린더 "일정 추가" 화면 주소(하루 종일 일정, 끝 날짜는 다음 날) */
export function googleEventUrl(e: JejuEvent, today: Ymd): string | null {
  const span = eventSpan(e, today);
  if (!span) return null;
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${day(span.start)}/${day(addDays(span.end, 1))}`,
    details: `${e.link}\n일정은 바뀔 수 있어요. 공식 안내를 확인하세요. (제주 하루)`,
  });
  if (e.addr) p.set("location", e.addr);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** 구독 캘린더 본문. today(서울 날짜)부터 CAL_DAYS일 뒤까지, 지난 날짜는 넣지 않는다. now는 DTSTAMP용 */
export function buildCalendar(q: CalQuery, today: Ymd, now: Date, events: JejuEvent[] = []): string {
  const stamp = stampOf(now);
  const days = Array.from({ length: CAL_DAYS + 1 }, (_, i) => addDays(today, i));
  const list: VEvent[] = [];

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
  if (q.eventIds.length) {
    const want = new Set(q.eventIds);
    for (const e of events) {
      const span = want.has(e.id) ? eventSpan(e, today) : null;
      if (span) list.push(eventVEvent(e, span));
    }
  }

  const name = q.markets.length ? `제주 하루 · 관심 시장 장날` : "제주 하루 · 관심 시장 장날(아직 없음)";
  return wrapCalendar(name, "제주 하루에서 하트를 누른 시장의 장날 일정. 장날은 바뀔 수 있으니 공식 안내를 함께 확인하세요.", list, stamp, true);
}

/** 구독 주소 만들기(화면용): 하트 누른 시장 코드만. 시장이 없으면 null(주소를 만들지 않는다) */
export function calendarUrl(origin: string, markets: string[]): string | null {
  const ids = [...new Set(markets)].sort().slice(0, CAL_MAX_MARKETS);
  if (!ids.length) return null;
  return `${origin}/api/calendar?markets=${ids.map(encodeURIComponent).join(",")}`;
}
