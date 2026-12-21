import { describe, it, expect } from "vitest";
import { planRoute } from "@/lib/route";

describe("오늘의 추천 루트 뼈대", () => {
  const market = { id: "jeju", name: "제주민속오일시장", km: "2km" };
  it("야외: 아침부터 풀코스, 노을은 일몰 40분 전, 저녁은 일몰 뒤", () => {
    const r = planRoute({ nowMin: 7 * 60, mode: "outdoor", market, sunset: "17:31" });
    expect(r.map((s) => `${s.time} ${s.search ?? "market"}`)).toEqual(["09:00 oreum", "11:00 market", "12:30 lunch", "14:00 sight", "15:30 cafe", "16:51 beach", "18:00 dinner"]);
    expect(r[5].title).toBe("바다 노을(일몰 17:31)");
  });
  it("실내: 장날이 없으면 장 칸 없음", () => {
    const r = planRoute({ nowMin: 8 * 60, mode: "indoor", market: null });
    expect(r.map((s) => s.search)).toEqual(["museum", "lunch", "museum2", "cafe", "dinner"]);
  });
  it("지나간 칸은 빼고 진행 중인 칸은 남김", () => {
    const r = planRoute({ nowMin: 13 * 60, mode: "outdoor", sunset: "17:31" });
    expect(r[0]).toMatchObject({ time: "12:30", search: "lunch" });
  });
  it("밤늦게는 빈 루트", () => {
    expect(planRoute({ nowMin: 23 * 60 + 50, mode: "indoor" })).toEqual([]);
  });
});
