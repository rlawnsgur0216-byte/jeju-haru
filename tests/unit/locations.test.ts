import { describe, it, expect } from "vitest";
import { toGrid } from "@/lib/weather/grid";
import locations from "@/data/locations.json";

// 기상청 단기예보 활용가이드 첨부 '격자_위경도(2610)'의 격자 X·Y (2026-12-16 대조)
const OFFICIAL: Record<string, [number, number]> = {
  nohyeong: [52, 38], yeon: [52, 38], ido2: [53, 38], ara: [53, 37], samyang: [54, 38],
  aewol: [49, 37], hallim: [48, 36], hangyeong: [46, 35], jocheon: [55, 39], gujwa: [59, 38],
  udo: [60, 38], jeongbang: [53, 32], donghong: [53, 33], jungmun: [51, 32], daejeong: [48, 32],
  andeok: [49, 32], namwon: [56, 33], pyoseon: [58, 34], seongsan: [60, 37],
};

describe("동네 좌표 → 기상청 격자", () => {
  it("모든 동네가 공식 목록에 있다", () => {
    expect(locations.locations.map((l) => l.id).sort()).toEqual(Object.keys(OFFICIAL).sort());
  });
  for (const l of locations.locations) {
    it(`${l.name}: 공식 격자 ${OFFICIAL[l.id]?.join(",")}`, () => {
      const g = toGrid(l.lat, l.lng);
      expect([g.nx, g.ny]).toEqual(OFFICIAL[l.id]);
    });
  }
});
