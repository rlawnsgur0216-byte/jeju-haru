// 장소 사진: 한국관광공사 TourAPI 키워드 검색(searchKeyword2)에서 이름이 맞는 곳의 대표 사진을 찾는다. 서버 전용.
// 사진은 공공누리(출처 표시)라 화면에 "사진: 한국관광공사"를 붙인다. 카카오 장소 자료는 저장하지 않고, 이름만 검색어로 쓴다.
import { eventItems, httpsImage } from "../events/parse";

const ENDPOINT = "https://apis.data.go.kr/B551011/KorService2/searchKeyword2";
const TTL = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; v: TourPhoto | null }>();

export interface TourPhoto {
  image: string;
  /** 작은 사진(image)이 깨졌을 때 대신 쓸 큰 사진. 관광공사 썸네일 주소가 404인 곳이 있다(2026-12-18 넥슨뮤지엄 확인) */
  fallback?: string | null;
  title: string;
  credit: "한국관광공사";
  /** 관광공사 저작권 유형(Type1 = 공공누리 1유형 등). 응답에 없으면 null */
  license: string | null;
}

/** 비교용: 띄어쓰기·괄호 안 글자 무시 */
export const norm = (s: string) => s.replace(/\(.*?\)|\[.*?\]|\s/g, "").toLowerCase();

/** 검색 결과 중 이름이 같은 곳 → 우리 이름으로 시작하는 곳(예: 서우봉 → 서우봉둘레길) 순으로, 사진이 있는 것만.
 *  이름 일부만 겹치는 곳(제주민속오일시장 ↔ 세화민속오일시장)은 다른 곳 사진이 붙을 수 있어 쓰지 않는다. 공공누리(Type1·Type3)가 아닌 사진도 쓰지 않는다. */
export function pickPhoto(items: any[], name: string): TourPhoto | null {
  const want = norm(name);
  if (want.length < 2) return null;
  const withImg = items
    .map((r) => ({ r, title: String(r.title ?? ""), image: httpsImage(r.firstimage2) ?? httpsImage(r.firstimage), big: httpsImage(r.firstimage), lic: r.cpyrhtDivCd ? String(r.cpyrhtDivCd) : null }))
    .filter((x) => x.image && x.title && (!x.lic || /^Type[13]$/i.test(x.lic)));
  const exact = withImg.find((x) => norm(x.title) === want);
  // 두 글자 이름은 "카페"→"카페○○"처럼 엉뚱한 곳이 붙을 수 있어 이름이 같을 때만 쓴다
  const near = exact ?? (want.length >= 3 ? withImg.find((x) => norm(x.title).startsWith(want)) : undefined);
  return near ? { image: near.image!, ...(near.big && near.big !== near.image ? { fallback: near.big } : {}), title: near.title, credit: "한국관광공사", license: near.lic } : null;
}

/** 관광공사에 다른 이름으로 올라간 곳을 위해 바꿔 볼 이름들(예: 세화오일시장 → 세화민속오일시장, 제주민속오일시장 → 제주시민속오일시장) */
export function nameVariants(name: string): string[] {
  const n = name.trim();
  const out = [n];
  if (/오일시장$/.test(n) && !/민속오일시장$/.test(n)) out.push(n.replace(/오일시장$/, "민속오일시장"));
  if (/오일시장$/.test(n) && !/(민속|향토)오일시장$/.test(n)) out.push(n.replace(/오일시장$/, "향토오일시장"));
  if (/오일시장$/.test(n)) out.push(n.replace(/(민속|향토)?오일시장$/, "오일장"));
  // 카카오 지점 이름("에이프릴 노형점", "카페일리터 제주노형점", "빽다방 탐라도서관8")과 끝의 "제주"("육필문학관 제주")는 떼고 찾는다
  const words = n.split(/\s+/);
  const base = words.filter((w, i) => i === 0 || !/(점|\d+)$|^제주$/.test(w)).join(" ");
  if (base !== n) out.push(base);
  // "삼무공원 배두리오름"처럼 띄어 쓴 카카오 이름은 마지막 낱말(장소 이름), 그다음 첫 낱말(그 장소가 있는 곳)로도 찾는다
  const bw = base.split(/\s+/);
  if (bw.length > 1) {
    const last = bw[bw.length - 1];
    if (last.length >= 3) out.push(last);
    if (bw[0].length >= 3 && !/^제주/.test(bw[0])) out.push(bw[0]);
  }
  if (/^제주(?!시)/.test(n)) out.push(n.replace(/^제주\s?/, "제주시"));
  return [...new Set(out)];
}

export async function findTourPhoto(name: string, key: string): Promise<TourPhoto | null> {
  const k = norm(name);
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  let v: TourPhoto | null = null;
  for (const variant of nameVariants(name)) {
    v = await searchOnce(variant, key);
    if (v) break;
  }
  cache.set(k, { at: Date.now(), v });
  if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
  return v;
}

async function searchOnce(name: string, key: string): Promise<TourPhoto | null> {
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const params = new URLSearchParams({ numOfRows: "20", pageNo: "1", MobileOS: "ETC", MobileApp: "jeju-haru", _type: "json", arrange: "A", keyword: name, lDongRegnCd: "50" });
  const res = await fetch(`${ENDPOINT}?serviceKey=${keyPart}&${params}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  const body = await res.text();
  let items: any[] = [];
  try {
    items = eventItems(JSON.parse(body));
  } catch {
    throw new Error(`photo lookup failed (HTTP ${res.status})`);
  }
  return pickPhoto(items, name);
}
