// 제주 공연·전시(한국문화정보원 한눈에보는문화정보). 한국관광공사 행사정보에 없는 전시·공연을 보강한다. 서버 전용.
// 응답이 XML이라 <item> 안의 태그를 그대로 읽는다. 항목 이름은 실제 응답으로 확인 전이라(verified:false) 비슷한 이름을 함께 받는다.
import conf from "@/data/culture-source.json";
import { addDays, type Ymd } from "../date";
import { ApiError } from "../sea/parse";
import type { JejuEvent } from "./types";

const compact = (d: Ymd) => d.replaceAll("-", "");
const ymdOf = (v: string | undefined): Ymd | null => {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null;
};
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]*>/g, "")
    .trim();

/** XML 문자열 → item 목록(태그 이름 → 글자) */
export function cultureItems(xml: string): Record<string, string>[] {
  const code = xml.match(/<returnReasonCode>(\d+)</)?.[1];
  if (code) throw new ApiError(`gateway ${code}`, ["20", "30", "31"].includes(code), code);
  const rc = xml.match(/<resultCode>([^<]*)</)?.[1]?.trim();
  if (rc && !["00", "0000", "0", "200"].includes(rc)) throw new ApiError(`result ${rc}`, false, rc);
  const out: Record<string, string>[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const rec: Record<string, string> = {};
    for (const f of m[1].matchAll(/<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g)) rec[f[1]] = decode(f[2]);
    out.push(rec);
  }
  return out;
}

const pick = (r: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) if (r[k]) return r[k];
  return undefined;
};

export function parseCulture(raw: Record<string, string>[], from: Ymd, to: Ymd): JejuEvent[] {
  const out: JejuEvent[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const title = pick(r, "title", "TITLE");
    const start = ymdOf(pick(r, "startDate", "startdate", "START_DATE"));
    const end = ymdOf(pick(r, "endDate", "enddate", "END_DATE")) ?? start;
    if (!title || !start || !end || end < from || start > to) continue;
    const area = pick(r, "area", "sido");
    // sido 거르기가 안 먹는 경우를 대비해 지역이 적혀 있으면 제주만 남긴다
    if (area && !area.includes("제주")) continue;
    const id = `culture-${pick(r, "seq", "SEQ") ?? `${title}-${start}`}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const place = pick(r, "place", "PLACE");
    const addr = [pick(r, "sigungu"), place].filter(Boolean).join(" ") || null;
    const url = pick(r, "url", "URL");
    out.push({
      id,
      title,
      start,
      end,
      addr,
      tel: null,
      link: url && /^https?:\/\//.test(url) ? url : conf.detail_search + encodeURIComponent(`제주 ${title}`),
      kind: pick(r, "realmName", "realmname") ?? "공연·전시",
    });
  }
  return out;
}

export async function fetchCulture(key: string, from: Ymd, to: Ymd): Promise<JejuEvent[]> {
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const all: Record<string, string>[] = [];
  // 길게 이어지는 전시도 잡히게 시작일을 90일 앞당긴다. 100개씩 최대 3쪽.
  for (let page = 1; page <= 3; page++) {
    const params = new URLSearchParams({ from: compact(addDays(from, -90)), to: compact(to), cPage: String(page), rows: "100", [conf.region_param]: conf.region_value });
    const res = await fetch(`${conf.endpoint}?serviceKey=${keyPart}&${params}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const items = cultureItems(await res.text());
    all.push(...items);
    if (items.length < 100) break;
  }
  return parseCulture(all, from, to);
}

export const cultureSource = { name: conf.source_name, url: conf.source_url, verified: conf.verified };
