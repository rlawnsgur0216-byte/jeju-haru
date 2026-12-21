// 카카오 장소 검색 결과를 화면에 보여 주기 전에 다듬는다(저장하지 않는다).

/** "제주특별자치도 제주시 노형9길 15" → "노형9길 15" */
export function shortAddr(road?: string, jibun?: string): string {
  return (road || jibun || "").replace(/^제주특별자치도\s*/, "").replace(/^(제주시|서귀포시)\s*/, "");
}

/** 같은 이름(띄어쓰기 무시)이 30m 안에 또 있으면 같은 곳으로 보고 하나만 남긴다. 이름이 같아도 떨어져 있으면 다른 곳이다 */
export function dedupeSpotsByPlace<T extends { id: string; name: string; lat: number; lng: number }>(list: T[]): T[] {
  const out: T[] = [];
  for (const s of list) {
    const key = s.name.replace(/\s+/g, "");
    const dup = out.some((o) => {
      if (o.id === s.id) return true;
      if (o.name.replace(/\s+/g, "") !== key) return false;
      const dy = (o.lat - s.lat) * 111000;
      const dx = (o.lng - s.lng) * 111000 * Math.cos((s.lat * Math.PI) / 180);
      return Math.hypot(dx, dy) < 30;
    });
    if (!dup) out.push(s);
  }
  return out;
}

/** 추천에서 빼는 곳: 아이 놀이시설(키즈카페), 다방, 만화·보드·스터디·룸카페, PC방, 애견·무인·라이브카페,
 *  해수욕장 안의 상황실·주차장·화장실처럼 장소가 아닌 시설. 이름과 카카오 분류(category_name)를 함께 본다 */
const NOT_RECOMMEND = /키즈|어린이공원|소공원|쌈지공원|놀이터|족구장|축구장|야구장|테니스장|게이트볼|운동장|체육시설|놀이방|놀이시설|실내놀이터|다방|만화|보드카페|스터디|룸카페|PC방|피시방|애견|무인|라이브카페|상황실|주차장|화장실|샤워장|안내소|입출구|도로명/;
export function isRecommendable(d: { place_name?: string; category_name?: string }): boolean {
  return !NOT_RECOMMEND.test(`${d.place_name ?? ""} ${d.category_name ?? ""}`);
}
