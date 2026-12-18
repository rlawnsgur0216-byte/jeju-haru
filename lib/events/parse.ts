// 한국관광공사 행사정보조회 응답 → 화면용 행사 목록.
// 포털 문서에 응답 항목 이름이 따로 없어(2026-12-17 확인) 흔히 쓰이는 이름(eventstartdate 등)과 낙타표기(eventStartDate) 둘 다 받는다.
import { ApiError } from "../sea/parse";
import type { Ymd } from "../date";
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
    out.push({ id, title, start, end, addr, tel: text(r.tel), link: linkBase + encodeURIComponent(title), image, imageCredit: image ? "한국관광공사" : undefined });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title));
}

/** 두 출처 합치기: 제목이 같은(띄어쓰기·괄호 무시) 행사는 먼저 온 것(관광공사)만 남기고 시작일 순으로. */
export function mergeEvents(primary: JejuEvent[], extra: JejuEvent[]): JejuEvent[] {
  const key = (t: string) => t.replace(/\s|\(.*?\)|\[.*?\]/g, "").toLowerCase();
  const seen = new Set(primary.map((e) => key(e.title)));
  const out = [...primary];
  for (const e of extra) {
    const k = key(e.title);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title));
}

/** 행사 날짜 배지: 진행 중 / 오늘까지 / 오늘 시작 / D-3 */
export function eventBadge(e: Pick<JejuEvent, "start" | "end">, today: Ymd): { label: string; tone: "ok" | "sea" | "neutral" } {
  if (e.start <= today && today <= e.end) {
    if (e.end === today) return { label: "오늘까지", tone: "ok" };
    if (e.start === today) return { label: "오늘 시작", tone: "ok" };
    return { label: "진행 중", tone: "ok" };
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
