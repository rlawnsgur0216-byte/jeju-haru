// 제주 공연·전시(한국문화정보원 한눈에보는문화정보). 한국관광공사 행사정보에 없는 전시·공연을 보강한다. 서버 전용.
// 응답이 XML이라 <item> 안의 태그를 그대로 읽는다. 항목 이름(title·startDate·endDate·place·realmName·area·sigungu·seq)은 2026-12-18 실제 응답으로 확인.
// 지역 조건은 area2(sido=제주)에서만 먹고, 한 쪽 크기·쪽 번호 이름은 numOfrows·PageNo다(period2의 sido, rows·cPage는 무시됨).
import conf from "@/data/culture-source.json";
import { addDays, type Ymd } from "../date";
import { httpsImage } from "./parse";
import { ApiError } from "../sea/parse";
import type { JejuEvent } from "./types";

const compact = (d: Ymd) => d.replaceAll("-", "");
const ymdOf = (v: string | undefined): Ymd | null => {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null;
};
const ENT: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&", times: "×", middot: "·", nbsp: " " };
const unent = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
// 제목에 "&amp;lt;"처럼 두 번 감싼 글자가 와서 두 번 푼다. 꺾쇠 제목(<불편한 편의점>)은 태그로 보고 지우지 않게, 태그 지우기는 맨 앞에서 한 번만.
const decode = (s: string) => unent(unent(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, ""))).trim();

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
    // 지역이 비어 있는 자료도 와서(전국 목록에서 확인), 지역이나 시·군·장소 이름에 제주가 보일 때만 남긴다
    const area = pick(r, "area", "sido") ?? "";
    const where = [area, pick(r, "sigungu") ?? "", pick(r, "place") ?? ""].join(" ");
    if (area ? !area.includes("제주") : !/제주|서귀포/.test(where)) continue;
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
      // 2026-12-18 진단: 이 API 응답에는 공식 홈페이지 항목이 없어 거의 늘 검색 링크다
      linkType: url && /^https?:\/\//.test(url) ? "official" : "search",
      origin: "culture",
      kind: pick(r, "realmName", "realmname") ?? "공연·전시",
      image: httpsImage(pick(r, "thumbnail", "imgUrl")),
      imageCredit: pick(r, "thumbnail", "imgUrl") ? "한국문화정보원" : undefined,
    });
  }
  return out;
}

export async function fetchCulture(key: string, from: Ymd, to: Ymd, lookbackDays = 365): Promise<JejuEvent[]> {
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const all: Record<string, string>[] = [];
  // 길게 이어지는 전시도 잡히게 시작일을 lookbackDays 앞당기고, 100개씩 끝 쪽까지 받는다(안전하게 최대 20쪽).
  for (let page = 1; page <= 20; page++) {
    const params = new URLSearchParams({ from: compact(addDays(from, -lookbackDays)), to: compact(to), PageNo: String(page), numOfrows: "100", [conf.region_param]: conf.region_value });
    const res = await fetch(`${conf.endpoint}?serviceKey=${keyPart}&${params}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const items = cultureItems(await res.text());
    all.push(...items);
    if (items.length < 100) break;
  }
  return parseCulture(all, from, to);
}

export const cultureSource = { name: conf.source_name, url: conf.source_url, verified: conf.verified };
