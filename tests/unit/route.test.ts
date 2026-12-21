import { describe, it, expect } from "vitest";
import { parseTransport, planRoute, searchRadius, seededRandom, type RouteEvent } from "@/lib/route";

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const market = { id: "jeju", name: "제주민속오일시장", km: "2km" };
const ev = (id: string): RouteEvent => ({ id, title: `행사 ${id}`, kind: "전시", venue: "제주도립미술관", addr: "제주시 1100로", km: "3km", link: "https://example.com" });
const keyOf = (s: { search: string | null; market?: unknown; event?: { id: string } }) => s.search ?? (s.market ? "market" : `event:${s.event?.id}`);

describe("오늘의 추천 루트(유연)", () => {
  it("점심·저녁은 늘 있고 시간 순서, 점심은 12시 이후·저녁은 18시 이후", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const r = planRoute({ nowMin: 7 * 60, mode: "outdoor", sunset: "17:31", seed });
      const mins = r.map((s) => toMin(s.time));
      expect([...mins].sort((x, y) => x - y)).toEqual(mins);
      const lunch = r.find((s) => s.search === "lunch")!;
      const dinner = r.find((s) => s.search === "dinner")!;
      expect(toMin(lunch.time)).toBeGreaterThanOrEqual(12 * 60);
      expect(toMin(dinner.time)).toBeGreaterThanOrEqual(18 * 60);
    }
  });
  it("오늘 행사와 장날을 넣는다(장날은 점심 전)", () => {
    const r = planRoute({ nowMin: 7 * 60, mode: "outdoor", market, sunset: "17:31", events: [ev("1"), ev("2")], seed: "x" });
    const keys = r.map(keyOf);
    expect(keys).toContain("market");
    expect(keys.filter((k) => k.startsWith("event:"))).toHaveLength(2);
    expect(keys.indexOf("market")).toBeLessThan(keys.indexOf("lunch"));
  });
  it("날짜(시드)가 바뀌면 조합이 달라질 수 있다", () => {
    const seen = new Set(["1", "2", "3", "4", "5", "6", "7", "8"].map((seed) => planRoute({ nowMin: 7 * 60, mode: "outdoor", sunset: "17:31", seed }).map(keyOf).join(",")));
    expect(seen.size).toBeGreaterThan(1);
  });
  it("같은 시드면 같은 루트", () => {
    const a = planRoute({ nowMin: 7 * 60, mode: "indoor", seed: "same" });
    expect(planRoute({ nowMin: 7 * 60, mode: "indoor", seed: "same" })).toEqual(a);
  });
  it("이동 수단: 대중교통은 칸이 적고, 도보는 오름·드라이브 없음", () => {
    for (const seed of ["1", "2", "3", "4", "5"]) {
      const car = planRoute({ nowMin: 7 * 60, mode: "outdoor", sunset: "17:31", seed });
      const bus = planRoute({ nowMin: 7 * 60, mode: "outdoor", sunset: "17:31", seed, transport: "transit" });
      expect(bus.length).toBeLessThan(car.length);
      const walk = planRoute({ nowMin: 7 * 60, mode: "outdoor", sunset: "17:31", seed, transport: "walk" });
      expect(walk.some((s) => s.search === "oreum" || s.search === "drive")).toBe(false);
    }
  });
  it("실내 날은 박물관 뒤에만 두 번째 실내 명소", () => {
    for (const seed of ["1", "2", "3", "4", "5", "6"]) {
      const keys = planRoute({ nowMin: 7 * 60, mode: "indoor", seed }).map(keyOf);
      if (keys.includes("museum2")) expect(keys.indexOf("museum")).toBeLessThan(keys.indexOf("museum2"));
    }
  });
  it("지나간 칸은 빼고, 밤늦게는 빈 루트", () => {
    const r = planRoute({ nowMin: 15 * 60, mode: "outdoor", sunset: "17:31", seed: "x" });
    expect(r.every((s) => toMin(s.time) + s.minutes > 15 * 60)).toBe(true);
    expect(planRoute({ nowMin: 23 * 60 + 50, mode: "indoor" })).toEqual([]);
  });
  it("찾는 거리·저장값 읽기·난수", () => {
    expect(searchRadius("oreum", "car", 15000)).toBe(15000);
    expect(searchRadius("oreum", "transit", 15000)).toBe(5000);
    expect(searchRadius("cafe", "walk", 3000)).toBe(800);
    expect(parseTransport("walk")).toBe("walk");
    expect(parseTransport("엉뚱")).toBe("car");
    const r = seededRandom("s");
    const v = r();
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  });
});
