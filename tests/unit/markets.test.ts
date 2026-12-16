import { describe, it, expect } from "vitest";
import { marketsOn, monthMarkets, opensOn, marketById, daysLabel, upcomingDates } from "@/lib/markets";

const ids = (date: string) => marketsOn(date).map((o) => o.market.id).sort();

describe("장날 끝자리 계산", () => {
  it("2·7일: 제주민속·표선", () => {
    expect(ids("2026-12-02")).toEqual(["jeju-minsok", "pyoseon"]);
    expect(ids("2026-12-27")).toEqual(["jeju-minsok", "pyoseon"]);
  });
  it("끝자리 0은 10·20·30일(세화 5·10일장)", () => {
    expect(ids("2026-12-10")).toContain("sehwa");
    expect(ids("2026-12-30")).toContain("sehwa");
    expect(ids("2026-12-25")).toContain("sehwa");
  });
  it("31일: 1·6일장은 열리지만 확인 필요", () => {
    const r = marketsOn("2026-12-31");
    expect(r.map((o) => o.market.id).sort()).toEqual(["daejeong", "hamdeok", "seongsan"]);
    expect(r.every((o) => o.uncertain)).toBe(true);
  });
  it("1일은 확인 필요가 아니다", () => {
    expect(marketsOn("2027-01-01").every((o) => !o.uncertain)).toBe(true);
  });
  it("평년 2월 28일(끝자리 8): 중문", () => {
    expect(ids("2027-02-28")).toEqual(["jungmun"]);
  });
  it("윤년 2월 29일(끝자리 9): 4·9일장", () => {
    expect(ids("2028-02-29")).toEqual(["goseong", "hallim", "seogwipo-hyangto"]);
  });
  it("2월은 30일이 없으니 세화 마지막 장은 25일", () => {
    const feb = monthMarkets(2027, 2, undefined, "sehwa");
    const dates = Object.entries(feb).filter(([, v]) => v.length).map(([d]) => d);
    expect(dates).toEqual(["2027-02-05", "2027-02-10", "2027-02-15", "2027-02-20", "2027-02-25"]);
  });
  it("필터를 고르면 그 시장만", () => {
    const m = monthMarkets(2026, 12, undefined, "hallim");
    expect(Object.values(m).filter((v) => v.length).length).toBe(6); // 4,9,14,19,24,29
  });
  it("라벨", () => {
    expect(daysLabel(marketById("sehwa")!)).toBe("5일·10일장");
    expect(opensOn(marketById("hallim")!, "2026-12-19")).not.toBeNull();
  });
  it("다가오는 장날은 월을 넘는다", () => {
    expect(upcomingDates(marketById("jeju-minsok")!, "2026-12-28", 3)).toEqual(["2027-01-02", "2027-01-07", "2027-01-12"]);
  });
});
