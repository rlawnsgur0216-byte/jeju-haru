import { describe, it, expect } from "vitest";
import { marketsOn, monthMarkets, opensOn, marketById, daysLabel, upcomingDates, matchMarketPlace, dday } from "@/lib/markets";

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
  it("31일: 공식 확인이 없어 장을 비워 둔다", () => {
    expect(marketsOn("2026-12-31")).toEqual([]);
  });
  it("다음 달 1일: 1·6일장은 열린다", () => {
    expect(marketsOn("2027-01-01").map((o) => o.market.id).sort()).toEqual(["daejeong", "hamdeok", "seongsan"]);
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

describe("장터 위치: 카카오 검색 결과 확인", () => {
  it("이름에 시장이 있고 주소의 시·동이 맞으면 고른다", () => {
    const mk = marketById("jeju-minsok")!;
    const pick = matchMarketPlace(mk, [
      { place_name: "도두봉", address_name: "제주특별자치도 제주시 도두일동 1" },
      { place_name: "제주시민속오일시장 공영주차장", address_name: "제주특별자치도 제주시 도두일동 1212" },
      { place_name: "제주민속오일시장", address_name: "제주특별자치도 제주시 도두일동 1212" },
    ]);
    expect(pick?.place_name).toBe("제주민속오일시장");
  });
  it("다른 동네의 같은 이름이면 고르지 않는다", () => {
    const mk = marketById("jeju-minsok")!;
    expect(matchMarketPlace(mk, [{ place_name: "민속오일시장", address_name: "서귀포시 동홍동 1" }])).toBeNull();
    expect(matchMarketPlace(mk, [])).toBeNull();
    // 성산오일시장을 찾으면 카카오가 고성오일시장(고성리)을 주는데, 성산리가 아니므로 고르지 않는다
    expect(matchMarketPlace(marketById("seongsan")!, [{ place_name: "고성오일시장", address_name: "제주특별자치도 서귀포시 성산읍 고성리 1180-34" }])).toBeNull();
  });
});

describe("가까운 순서(2026-12-17 피드백)", () => {
  it("성산읍에서는 성산·고성이 제주민속보다 먼저", async () => {
    const { sortByDistance, marketById } = await import("@/lib/markets");
    const { placeById } = await import("@/lib/locations");
    const list = ["jeju-minsok", "seongsan", "goseong"].map((id) => ({ market: marketById(id)! }));
    const sorted = sortByDistance(list, placeById("seongsan")!).map((o) => o.market.id);
    expect(sorted[sorted.length - 1]).toBe("jeju-minsok");
  });
  it("모든 시장이 거리 기준 동네를 가진다", async () => {
    const { marketData, marketHome } = await import("@/lib/markets");
    for (const m of marketData.markets) expect(marketHome(m) !== null).toBe(true);
  });
});

describe("장날 D-배지", () => {
  it("오늘·내일·D-n·지난 장", () => {
    expect(dday("2026-12-18", "2026-12-18")).toEqual({ label: "오늘", tone: "citrus" });
    expect(dday("2026-12-19", "2026-12-18").label).toBe("내일");
    expect(dday("2026-12-21", "2026-12-18")).toEqual({ label: "D-3", tone: "sea" });
    expect(dday("2026-12-23", "2026-12-18")).toEqual({ label: "D-5", tone: "neutral" });
    expect(dday("2026-12-17", "2026-12-18").label).toBe("지난 장");
  });
  it("월말·연말을 넘어도 날 수가 맞다", () => {
    expect(dday("2027-01-02", "2026-12-30").label).toBe("D-3");
    expect(dday("2026-03-01", "2026-02-28").label).toBe("내일");
    expect(dday("2027-01-01", "2026-12-31").label).toBe("내일");
  });
});
