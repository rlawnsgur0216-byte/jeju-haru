// 장소 검색 결과 정렬: 이름이 검색어와 같음 → 검색어로 시작 → 검색어를 포함 → 나머지, 같은 묶음 안에서는 가까운 순.
// "카페"처럼 가게 종류 낱말이면 이름 일치가 의미 없으니 가까운 순만 쓴다.
import { isGenericPlaceWord, normQuery } from "./keywords";

export interface Rankable {
  name: string;
  distance: number | null;
}

export function nameTier(name: string, query: string): 0 | 1 | 2 | 3 {
  const n = normQuery(name);
  const q = normQuery(query);
  if (!q) return 3;
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.includes(q)) return 2;
  // 띄어 쓴 여러 낱말("협재 해수욕장")은 낱말이 모두 이름에 있으면 '포함'으로 본다
  const words = query.split(/\s+/).map(normQuery).filter((w) => w.length >= 2);
  if (words.length > 1 && words.every((w) => n.includes(w))) return 2;
  return 3;
}

export function rankPlaces<T extends Rankable>(hits: T[], query: string): T[] {
  const byDistance = (a: T, b: T) => (a.distance ?? Infinity) - (b.distance ?? Infinity);
  if (isGenericPlaceWord(query)) return [...hits].sort(byDistance);
  return [...hits].sort((a, b) => nameTier(a.name, query) - nameTier(b.name, query) || byDistance(a, b));
}
