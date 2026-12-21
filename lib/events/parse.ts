// 한국관광공사 행사정보조회 응답 → 화면용 행사 목록.
// 포털 문서에 응답 항목 이름이 따로 없어(2026-12-17 확인) 흔히 쓰이는 이름(eventstartdate 등)과 낙타표기(eventStartDate) 둘 다 받는다.
import { ApiError } from "../sea/parse";
import { addDays, dayOfWeek, type Ymd } from "../date";
import type { JejuEvent } from "./types";

const ymdOf = (v: unknown): Ymd | null => {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null;
};
/** 이미지 주소: http는 https로(배포 사이트가 https라 섞인 주소는 막힌다) */
export const httpsImage = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  if (!/^https?:\/\//i.test(s)) return null;
  return s.replace(/^http:\/\//i, "https://");
};
const text = (v: unknown) => {
  const s = String(v ?? "").replace(/<[^>]*>/g, "").trim();
  return s ? s : null;
};

export function eventItems(json: any): any[] {
  const gw = json?.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (gw) {
    const code = String(gw.returnReasonCode ?? "");
    throw new ApiError(`gateway ${code} ${gw.errMsg ?? ""}`.trim(), ["20", "30", "31"].includes(code), code);
  }
  const root = json?.response ?? json;
  const code = String(root?.header?.resultCode ?? "");
  if (code && !["0000", "00", "0", "200"].includes(code)) {
    if (code === "03") return [];
    throw new ApiError(`result ${code} ${root?.header?.resultMsg ?? ""}`.trim(), ["20", "30"].includes(code), code);
  }
  const items = root?.body?.items;
  const item = items?.item ?? (Array.isArray(items) ? items : null);
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

export function parseEvents(raw: any[], from: Ymd, to: Ymd, linkBase: string): JejuEvent[] {
  const out: JejuEvent[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const title = text(r.title);
    const start = ymdOf(r.eventstartdate ?? r.eventStartDate);
    const end = ymdOf(r.eventenddate ?? r.eventEndDate) ?? start;
    if (!title || !start || !end) continue;
    // 오늘~to 사이에 하루라도 열리는 행사만
    if (end < from || start > to) continue;
    const id = String(r.contentid ?? r.contentId ?? `${title}-${start}`);
    if (seen.has(id)) continue;
    seen.add(id);
    const addr = [text(r.addr1), text(r.addr2)].filter(Boolean).join(" ") || null;
    // 목록용 작은 사진(firstimage2) 먼저. 관광공사 사진은 공공누리(출처 표시)
    const image = httpsImage(r.firstimage2) ?? httpsImage(r.firstimage);
    out.push({ id, title, start, end, addr, tel: text(r.tel), link: linkBase + encodeURIComponent(title), linkType: "search", origin: "tour", image, imageCredit: image ? "한국관광공사" : undefined });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title));
}

/** 제목 비교용: 짧은 괄호 덧말(2027)·[무료] 등과 띄어쓰기·특수문자를 지우고 소문자로 */
export const normTitle = (t: string) => t.replace(/\([^)]{0,12}\)|\[[^\]]{0,12}\]/g, "").replace(/[^0-9a-z가-힣]/gi, "").toLowerCase();
/** 장소 비교용: 시·도·시군 이름과 띄어쓰기·특수문자를 지운다 */
const normPlace = (p: string | null) => (p ?? "").replace(/제주특별자치도|제주도|제주시|서귀포시/g, "").replace(/[^0-9a-z가-힣]/gi, "").toLowerCase();
/** 같은 장소로 볼지: 한쪽이 비었거나, 한쪽이 다른 쪽의 앞 네 글자를 품고 있으면 같다고 본다(주소·장소 이름 표기가 출처마다 달라서) */
const samePlace = (a: string | null, b: string | null) => {
  const x = normPlace(a);
  const y = normPlace(b);
  if (!x || !y) return true;
  return x.includes(y.slice(0, 4)) || y.includes(x.slice(0, 4));
};
/** 둘 중 남길 것: 공식 링크 > 이미지 > 먼저 온 것. 빠진 칸(주소·전화·이미지·분류)은 다른 쪽에서 채운다 */
function pickBetter(a: JejuEvent, b: JejuEvent): JejuEvent {
  const score = (e: JejuEvent) => (e.linkType === "official" ? 2 : 0) + (e.image ? 1 : 0);
  const [win, lose] = score(b) > score(a) ? [b, a] : [a, b];
  return {
    ...win,
    addr: win.addr ?? lose.addr,
    tel: win.tel ?? lose.tel,
    kind: win.kind ?? lose.kind,
    image: win.image ?? lose.image,
    imageCredit: win.image ? win.imageCredit : lose.imageCredit,
    ...(lose.linkType === "official" && win.linkType !== "official" ? { link: lose.link, linkType: "official" as const } : {}),
  };
}

/** 여러 출처 합치기: '제목(괄호·띄어쓰기·특수문자 무시) + 시작일 + 장소'가 같으면 한 행사로 합치고 시작일 순으로. */
export function mergeEvents(...lists: JejuEvent[][]): JejuEvent[] {
  const out: JejuEvent[] = [];
  for (const e of lists.flat()) {
    const i = out.findIndex((o) => normTitle(o.title) === normTitle(e.title) && o.start === e.start && samePlace(o.addr, e.addr));
    if (i >= 0) out[i] = pickBetter(out[i], e);
    else out.push(e);
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title));
}

/** 행사 날짜 배지: 진행 중 / 오늘까지 / 오늘 시작 / D-3 */
export function eventBadge(e: Pick<JejuEvent, "start" | "end">, today: Ymd): { label: string; tone: "gold" | "sea" | "neutral" } {
  if (e.start <= today && today <= e.end) {
    if (e.end === today) return { label: "오늘까지", tone: "gold" };
    if (e.start === today) return { label: "오늘 시작", tone: "gold" };
    return { label: "진행 중", tone: "gold" };
  }
  const days = Math.round((Date.parse(e.start) - Date.parse(today)) / 86400000);
  return { label: `D-${days}`, tone: days <= 3 ? "sea" : "neutral" };
}

/** 오늘 열리고 있는 행사(곧 끝나는 것부터) — 오늘 화면용 */
export function ongoingEvents<T extends Pick<JejuEvent, "start" | "end" | "title">>(list: T[], today: Ymd): T[] {
  return list.filter((e) => e.start <= today && today <= e.end).sort((a, b) => a.end.localeCompare(b.end) || a.title.localeCompare(b.title));
}

/** 내일 이후 새로 시작하는 행사(시작일 순) — 주간 화면용 */
export function upcomingEvents<T extends Pick<JejuEvent, "start" | "end" | "title">>(list: T[], today: Ymd): T[] {
  return list.filter((e) => e.start > today).sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/** 6개월(180일) 넘게 이어지는 행사 = 상설·장기 전시로 따로 묶는다 */
export const LONG_RUN_DAYS = 180;
export function isLongRun(e: Pick<JejuEvent, "start" | "end">): boolean {
  return Math.round((Date.parse(e.end) - Date.parse(e.start)) / 86400000) >= LONG_RUN_DAYS;
}

/** 이번 주말(토·일). 오늘이 토요일이면 오늘~내일, 일요일이면 오늘만 */
export function weekendRange(today: Ymd): { from: Ymd; to: Ymd } {
  const dow = dayOfWeek(today); // 0 일 ~ 6 토
  if (dow === 0) return { from: today, to: today };
  const sat = addDays(today, 6 - dow);
  return { from: sat, to: addDays(sat, 1) };
}

/** 이번 주말에 하루라도 열리는 행사(장기 전시 포함), 시작일 순 */
export function weekendEvents<T extends Pick<JejuEvent, "start" | "end" | "title">>(list: T[], today: Ymd): T[] {
  const w = weekendRange(today);
  return list.filter((e) => e.start <= w.to && e.end >= w.from).sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/** 오늘 화면용: 지금 열리는 행사 중 장기 전시를 빼고, 이번 주(오늘~6일 뒤)에 시작했거나 끝나는 행사를 먼저 */
export function homeEvents<T extends Pick<JejuEvent, "start" | "end" | "title">>(list: T[], today: Ymd): { main: T[]; long: T[] } {
  const ongoing = ongoingEvents(list, today);
  const weekEnd = addDays(today, 6);
  const weekStart = addDays(today, -6);
  const thisWeek = (e: T) => (e.start >= weekStart && e.start <= today) || e.end <= weekEnd;
  const short = ongoing.filter((e) => !isLongRun(e));
  return { main: [...short.filter(thisWeek), ...short.filter((e) => !thisWeek(e))], long: ongoing.filter(isLongRun) };
}

/** 이번 주(오늘~6일 뒤)에 하루라도 열리는 행사. 행사 탭의 '지금 열리는 행사' + '이번 주에 시작'과 같은 묶음.
 *  곧 끝나는 순(같으면 먼저 시작한 순), 6개월 넘는 상설·장기 전시는 long으로 따로 */
export function weekOpenEvents<T extends Pick<JejuEvent, "start" | "end" | "title">>(list: T[], today: Ymd): { main: T[]; long: T[] } {
  const last = addDays(today, 6);
  const open = list
    .filter((e) => e.start <= last && e.end >= today)
    .sort((a, b) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  return { main: open.filter((e) => !isLongRun(e)), long: open.filter(isLongRun) };
}

/** 곧 시작하는 행사(내일 이후 시작, 가까운 순) — 행사가 적은 날 빈 칸 대신 보여 준다 */
export function soonEvents<T extends Pick<JejuEvent, "start" | "end" | "title">>(list: T[], today: Ymd, n = 3): T[] {
  return upcomingEvents(list, today).slice(0, n);
}
