import { describe, it, expect } from "vitest";
import { dedupeSpotsByPlace, isRecommendable, shortAddr } from "@/lib/spots";

// 2026-12-17 노형동 실제 응답 모양: 이름이 같은 재활용도움센터가 서로 다른 주소에 여러 곳
const s = (id: string, name: string, lat: number, lng: number) => ({ id, name, lat, lng });

describe("클린하우스 목록 다듬기", () => {
  it("이름이 같아도 떨어져 있으면 다른 곳으로 남긴다", () => {
    const list = [s("1", "노형동재활용도움센터", 33.48344, 126.47688), s("2", "노형동재활용도움센터", 33.48272, 126.48228), s("3", "노형동 재활용도움센터", 33.48889, 126.48495)];
    expect(dedupeSpotsByPlace(list)).toHaveLength(3);
  });
  it("같은 이름이 30m 안에 또 있으면 하나만", () => {
    const list = [s("1", "노형동재활용도움센터", 33.48344, 126.47688), s("9", "노형동 재활용도움센터", 33.4835, 126.4769)];
    expect(dedupeSpotsByPlace(list).map((x) => x.id)).toEqual(["1"]);
  });
  it("같은 id는 하나만", () => {
    expect(dedupeSpotsByPlace([s("1", "a", 33, 126), s("1", "a", 33, 126)])).toHaveLength(1);
  });
  it("주소는 시까지 떼고 도로명 우선", () => {
    expect(shortAddr("제주특별자치도 제주시 노형9길 15", "제주특별자치도 제주시 노형동 3793")).toBe("노형9길 15");
    expect(shortAddr("", "제주특별자치도 서귀포시 성산읍 고성리 1")).toBe("성산읍 고성리 1");
  });
});

describe("추천에서 빼는 곳", () => {
  const ok = (place_name: string, category_name: string) => isRecommendable({ place_name, category_name });
  it("키즈카페·다방·만화카페·시설은 빼고 보통 카페·해변·드라이브코스는 남김", () => {
    expect(ok("베이비카페어놀 노형점", "가정,생활 > 유아 > 놀이시설 > 키즈카페")).toBe(false);
    expect(ok("빽다방 노형점", "음식점 > 카페 > 커피전문점 > 빽다방")).toBe(false);
    expect(ok("벌툰 제주한라대점", "가정,생활 > 여가시설 > 만화방 > 만화카페 > 벌툰")).toBe(false);
    expect(ok("삼양해수욕장종합상황실", "여행 > 관광,명소 > 해수욕장,해변")).toBe(false);
    expect(ok("용담해안도로 주차장", "교통,수송 > 교통시설 > 주차장")).toBe(false);
    expect(ok("65호어린이공원", "여행 > 공원 > 도시근린공원 > 어린이공원")).toBe(false);
    expect(ok("노형근린공원 족구장", "스포츠,레저 > 구기스포츠 > 족구장")).toBe(false);
    expect(ok("잔물결시티로스터스", "음식점 > 카페")).toBe(true);
    expect(ok("함덕해수욕장", "여행 > 관광,명소 > 해수욕장,해변")).toBe(true);
    expect(ok("용담해안도로", "여행 > 관광,명소 > 드라이브코스")).toBe(true);
  });
});
