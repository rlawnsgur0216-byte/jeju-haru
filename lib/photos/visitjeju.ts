// 비짓제주(제주관광공사) 오픈API. 서버 전용(키는 VISITJEJU_API_KEY).
// 행사 목록에 날짜가 없어 행사를 새로 더하지 않는다. 이미 있는 행사와 이름이 확실히 같을 때만 공식 상세 주소·사진을 붙이고,
// 관광공사에 사진이 없는 장소(작은 오름 등)의 사진을 찾는 데 쓴다. 목록은 서버 메모리에 24시간만 둔다.
import conf from "@/data/visitjeju-source.json";
import type { JejuEvent } from "../events/types";

const TTL = 24 * 60 * 60 * 1000;
const FAIL_WAIT = 10 * 60 * 1000;

export interface VjItem {
  id: string;
  title: string;
  image: string | null;
  thumb: string | null;
}

type Cat = "events" | "places";
const cache = new Map<Cat, { at: number; items: VjItem[] }>();
const failedAt = new Map<Cat, number>();
const inflight = new Map<Cat, Promise<VjItem[]>>();

export const vjDetailUrl = (id: string) => conf.detail_link + encodeURIComponent(id);
export const vjSource = { name: conf.source_name, url: conf.source_url, verified: conf.verified };

const https = (u: unknown) => (typeof u === "string" && /^https?:\/\//.test(u) ? u.replace(/^http:/, "https:") : null);

export function slim(raw: any): VjItem | null {
  const id = typeof raw?.contentsid === "string" ? raw.contentsid : null;
  const title = typeof raw?.title === "string" ? raw.title.trim() : "";
  if (!id || !title) return null;
  const p = raw?.repPhoto?.photoid;
  return { id, title, image: https(p?.imgpath), thumb: https(p?.thumbnailpath) ?? https(p?.imgpath) };
}

async function page(key: string, cat: Cat, n: number) {
  const params = new URLSearchParams({ apiKey: key, locale: "kr", category: conf.categories[cat], page: String(n) });
  const res = await fetch(`${conf.endpoint}?${params}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  const j: any = await res.json().catch(() => null);
  if (!j || String(j.result) !== "200") throw new Error(`visitjeju HTTP ${res.status} result ${j?.result ?? "-"}`);
  return { items: (j.items ?? []).map(slim).filter(Boolean) as VjItem[], pages: Number(j.pageCount) || 1 };
}

async function load(key: string, cat: Cat): Promise<VjItem[]> {
  const first = await page(key, cat, 1);
  const out = [...first.items];
  const rest = Array.from({ length: Math.min(first.pages, 30) - 1 }, (_, i) => i + 2);
  // 5쪽씩 나눠 부른다(한 번에 너무 많이 부르지 않게)
  for (let i = 0; i < rest.length; i += 5) {
    const got = await Promise.all(rest.slice(i, i + 5).map((n) => page(key, cat, n)));
    for (const g of got) out.push(...g.items);
  }
  return out;
}

/** 분류별 전체 목록(24시간 보관). 실패하면 10분 동안 다시 부르지 않고 빈 목록(꾸밈 자료라 화면은 그대로). */
export async function catalog(cat: Cat, key = process.env.VISITJEJU_API_KEY): Promise<VjItem[]> {
  if (!key) return [];
  const hit = cache.get(cat);
  if (hit && Date.now() - hit.at < TTL) return hit.items;
  if (Date.now() - (failedAt.get(cat) ?? 0) < FAIL_WAIT) return hit?.items ?? [];
  let p = inflight.get(cat);
  if (!p) {
    p = load(key, cat)
      .then((items) => {
        cache.set(cat, { at: Date.now(), items });
        return items;
      })
      .catch((e) => {
        failedAt.set(cat, Date.now());
        console.warn("[visitjeju]", cat, e instanceof Error ? e.message : "");
        return hit?.items ?? [];
      })
      .finally(() => inflight.delete(cat));
    inflight.set(cat, p);
  }
  return p;
}

/** 장소 이름 비교: 괄호 안 글자·띄어쓰기·기호 무시 */
const placeNorm = (s: string) => s.replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/** 장소 사진: 이름이 같은 곳 → (3자 이상일 때) 우리 이름으로 시작하는 곳 순, 사진 있는 것만. 관광공사 pickPhoto와 같은 기준. */
export function matchPlace(items: VjItem[], name: string): VjItem | null {
  const want = placeNorm(name);
  if (want.length < 2) return null;
  const withImg = items.filter((i) => i.thumb);
  return withImg.find((i) => placeNorm(i.title) === want) ?? (want.length >= 3 ? withImg.find((i) => placeNorm(i.title).startsWith(want)) ?? null : null);
}

/** 행사 제목을 덩어리로 나눈다: 괄호·꺾쇠·「」《》 안팎과 " - " 기준(":"로는 나누지 않는다: "SJC 아카이브 윈도우: 붉은 방"과 "…: 푸른 날"은 다른 전시). 앞의 연도·[지역] 머리말과 (한자) 같은 괄호 풀이는 뺀다. */
export function titleSegments(title: string): string[] {
  const t = title
    .replace(/^\s*\[[^\]]*\]\s*/, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[<>《》「」『』〈〉"“”'‘’]/g, "|")
    .replace(/\s[-–—]\s/g, "|");
  return t
    .split("|")
    .map((s) => s.replace(/^\s*20\d\d\s*/, "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase())
    .filter(Boolean);
}

/** 같은 행사인지: 제목 전체가 같거나, 8자 이상인 덩어리가 서로 하나 이상 같을 때만(짧은 장소 이름만 겹치는 다른 행사는 제외) */
export function sameEvent(a: string, b: string): boolean {
  const sa = titleSegments(a);
  const sb = titleSegments(b);
  if (sa.join("") && sa.join("") === sb.join("")) return true;
  return sa.some((x) => x.length >= 8 && sb.includes(x));
}

/** 이미 받은 행사에 비짓제주 공식 상세 주소(검색 링크일 때)와 사진(없을 때)을 붙인다. 붙인 개수도 돌려준다. */
export function enrichEvents(events: JejuEvent[], items: VjItem[]): { events: JejuEvent[]; matched: number } {
  let matched = 0;
  const out = events.map((e) => {
    if (e.linkType === "official" && e.image) return e;
    // 같은 행사로 보이는 비짓제주 항목이 둘 이상이면(전시와 그 연계 체험 등) 어느 쪽인지 몰라 붙이지 않는다
    const hits = items.filter((i) => sameEvent(e.title, i.title));
    const hit = hits.length === 1 ? hits[0] : null;
    if (!hit) return e;
    matched++;
    return {
      ...e,
      ...(e.linkType !== "official" ? { link: vjDetailUrl(hit.id), linkType: "official" as const } : {}),
      ...(!e.image && hit.thumb ? { image: hit.thumb, imageCredit: "비짓제주" } : {}),
    };
  });
  return { events: out, matched };
}
