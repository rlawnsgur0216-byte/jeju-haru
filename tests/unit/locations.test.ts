import { describe, it, expect } from "vitest";
import { toGrid } from "@/lib/weather/grid";
import locations from "@/data/locations.json";

// 기상청 단기예보 활용가이드 첨부 '격자_위경도(2610)'의 격자 X·Y (2026-12-18 43곳 전체 대조)
const OFFICIAL: Record<string, [number, number]> = {
  hallim: [48, 36], aewol: [49, 37], gujwa: [59, 38], jocheon: [55, 39], hangyeong: [46, 35],
  chuja: [48, 48], udo: [60, 38], ildo1: [53, 38], ildo2: [53, 38], ido1: [53, 38],
  ido2: [53, 38], samdo1: [53, 38], samdo2: [53, 38], yongdam1: [52, 38], yongdam2: [52, 38],
  geonip: [53, 38], hwabuk: [53, 38], samyang: [54, 38], bonggae: [54, 38], ara: [53, 37],
  ora: [52, 38], yeon: [52, 38], nohyeong: [52, 38], oedo: [51, 38], iho: [51, 38],
  dodu: [52, 38], daejeong: [48, 32], namwon: [56, 33], seongsan: [60, 37], andeok: [49, 32],
  pyoseon: [58, 34], songsan: [53, 32], jeongbang: [53, 32], jungang: [53, 32], cheonji: [53, 32],
  hyodon: [54, 33], yeongcheon: [54, 33], donghong: [53, 33], seohong: [53, 33], daeryun: [52, 32],
  daecheon: [52, 32], jungmun: [51, 32], yerae: [50, 32],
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
