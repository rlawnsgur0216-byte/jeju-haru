// 제주 공연(KOPIS 공연예술통합전산망 공연목록). 문화정보원 자료에 없는 연극·뮤지컬·콘서트를 보강한다. 서버 전용.
// 명세는 2026-12-21 KOPIS 'API 항목확인' 화면에서 확인(data/kopis-source.json). 한 번에 31일까지라 기간을 잘라 부른다.
import conf from "@/data/kopis-source.json";
import { addDays, type Ymd } from "../date";
import { httpsImage } from "./parse";
import { ApiError } from "../sea/parse";
import type { JejuEvent } from "./types";

const compact = (d: Ymd) => d.replaceAll("-", "");
/** "2026.12.21" → "2026-12-21" */
const ymdOf = (v: string | undefined): Ymd | null => {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null;
};
const ENT: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&", nbsp: " " };
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(Number(e.slice(1))) : (ENT[e.toLowerCase()] ?? m)))
    .trim();

/** XML → <db> 목록. 인증키 오류(02)는 '승인 전'으로 본다 */
export function kopisItems(xml: string): Record<string, string>[] {
  const code = xml.match(/<returncode>\s*(\d+)\s*</i)?.[1] ?? xml.match(/<resultCode>\s*(\d+)\s*</i)?.[1];
  if (code && code !== "00" && code !== "04") throw new ApiError(`kopis ${code}`, code === "02", code);
  if (!/<dbs[\s>]/.test(xml) && /SERVICE KEY IS NOT REGISTERED/i.test(xml)) throw new ApiError("kopis 02", true, "02");
  const out: Record<string, string>[] = [];
  for (const m of xml.matchAll(/<db>([\s\S]*?)<\/db>/g)) {
    const rec: Record<string, string> = {};
    for (const f of m[1].matchAll(/<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g)) rec[f[1]] = decode(f[2]);
    out.push(rec);
  }
  return out;
}

/** 제목·장소 끝의 지역 꼬리표 "[제주]", "[제주 서귀포]"는 뺀다(제주 앱이라 군더더기) */
export const dropRegionTag = (s: string) => s.replace(/\s*\[(제주|서귀포)[^\]]*\]\s*$/, "").trim();

export function parseKopis(raw: Record<string, string>[], from: Ymd, to: Ymd): JejuEvent[] {
  const out: JejuEvent[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const title = r.prfnm ? dropRegionTag(r.prfnm) : "";
    const start = ymdOf(r.prfpdfrom);
    const end = ymdOf(r.prfpdto) ?? start;
    if (!title || !start || !end || end < from || start > to) continue;
    // 지역 코드를 아직 확인하지 못해, 응답 지역이 제주인 것만 남긴다
    if (!/제주/.test(r.area ?? "")) continue;
    if (!r.mt20id || seen.has(r.mt20id)) continue;
    seen.add(r.mt20id);
    const poster = httpsImage(r.poster);
    out.push({
      id: `kopis-${r.mt20id}`,
      title,
      start,
      end,
      addr: r.fcltynm ? `제주 ${dropRegionTag(r.fcltynm)}` : null,
      tel: null,
      link: conf.detail_link + encodeURIComponent(r.mt20id),
      linkType: "official",
      origin: "kopis",
      kind: r.genrenm || "공연",
      image: poster,
      imageCredit: poster ? "KOPIS" : undefined,
    });
  }
  return out;
}

/** from~to를 31일씩 잘라 부른다(쪽마다 100개, 안전하게 기간마다 최대 5쪽) */
export async function fetchKopis(key: string, from: Ymd, to: Ymd): Promise<JejuEvent[]> {
  const all: Record<string, string>[] = [];
  for (let s = from; s <= to; s = addDays(s, conf.max_days_per_call)) {
    const e = addDays(s, conf.max_days_per_call - 1) < to ? addDays(s, conf.max_days_per_call - 1) : to;
    for (let page = 1; page <= 5; page++) {
      const params = new URLSearchParams({ service: key, stdate: compact(s), eddate: compact(e), cpage: String(page), rows: "100", [conf.region_param]: conf.region_value });
      const res = await fetch(`${conf.endpoint}?${params}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      const items = kopisItems(await res.text());
      all.push(...items);
      if (items.length < 100) break;
    }
  }
  return parseKopis(all, from, to);
}

export const kopisSource = { name: conf.source_name, url: conf.source_url, verified: conf.verified };
