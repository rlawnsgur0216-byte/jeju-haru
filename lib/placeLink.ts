// 앱 안 장소 지도(/place) 주소 만들기와, 카카오 검색 결과에서 그 장소 고르기.
// 주소에는 앱이 가진 이름·주소·동네 id만 넣는다(카카오 응답의 좌표·장소 ID는 넣지도 저장하지도 않는다).

/** /place?q=이름[&addr=주소][&near=동네id] */
export function placeHref(name: string, opts: { addr?: string | null; near?: string | null } = {}): string {
  const p = new URLSearchParams({ q: name.trim().slice(0, 80) });
  if (opts.addr?.trim()) p.set("addr", opts.addr.trim().slice(0, 120));
  if (opts.near) p.set("near", opts.near);
  return `/place?${p.toString()}`;
}

const norm = (s: string) => s.replace(/[\s·()\[\]《》「」<>'"]/g, "").toLowerCase();

/** 검색 결과 중 이름이 같은 곳 → 이름을 품은 곳 → 첫 결과. 주차장·정류장 같은 부속 시설은 이름이 같을 때만 */
export function pickPlace<T extends { place_name: string }>(name: string, list: T[]): T | null {
  if (!list.length) return null;
  const n = norm(name);
  const exact = list.find((d) => norm(d.place_name) === n);
  if (exact) return exact;
  const minor = /주차장|정류장|충전소|화장실|입출구|매표소/;
  const contains = list.find((d) => !minor.test(d.place_name) && (norm(d.place_name).includes(n) || n.includes(norm(d.place_name))));
  return contains ?? list.find((d) => !minor.test(d.place_name)) ?? list[0];
}

/** 행사 주소에서 장소 이름(마지막 낱말, 예: "제주4.3평화기념관") */
export function venueName(addr: string): string {
  return addr.replace(/^제주특별자치도\s*/, "").replace(/^(제주시|서귀포시)\s*/, "").split(/\s+/).at(-1) || addr;
}

/** 행사 주소("제주시 제주4.3평화공원 제주4.3평화기념관")에서 검색어 후보: 전체 → 시·군 뺀 나머지 → 마지막 낱말 */
export function addrQueries(addr: string): string[] {
  const a = addr.replace(/^제주특별자치도\s*/, "").trim();
  const noCity = a.replace(/^(제주시|서귀포시)\s*/, "");
  const last = noCity.split(/\s+/).at(-1) ?? "";
  return [...new Set([a, noCity, last].filter((x) => x.length >= 2))];
}
