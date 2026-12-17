import { describe, it, expect } from "vitest";
import { dedupeSpotsByPlace, shortAddr } from "@/lib/spots";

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
