import { describe, expect, it } from "vitest";
import { answerTopic, coreWord, isGenericPlaceWord } from "@/lib/search/keywords";
import { nameTier, rankPlaces } from "@/lib/search/rank";
import { conditionParts, marketForName, placeKind, prelimCompact, weatherPlaceFor } from "@/lib/search/conditions";
import type { DayView } from "@/lib/weather/dayView";

describe("장소 검색 정렬", () => {
  const hits = [
    { name: "협재해물라면오빠네", distance: 100 },
    { name: "협재해수욕장 주차장", distance: 300 },
    { name: "제주 협재해수욕장 앞 카페", distance: 50 },
    { name: "협재해수욕장", distance: 900 },
    { name: "금능해수욕장", distance: 20 },
  ];
  it("이름이 같음 → 시작 → 포함 → 나머지, 같은 묶음은 가까운 순", () => {
    expect(rankPlaces(hits, "협재해수욕장").map((h) => h.name)).toEqual(["협재해수욕장", "협재해수욕장 주차장", "제주 협재해수욕장 앞 카페", "금능해수욕장", "협재해물라면오빠네"]);
    expect(nameTier("협재 해수욕장 입구", "협재 해수욕장")).toBe(1);
    expect(nameTier("제주시 협재리 해수욕장", "협재 해수욕장")).toBe(2);
  });
  it("가게 종류 낱말은 가까운 순만", () => {
    expect(isGenericPlaceWord("카페")).toBe(true);
    expect(isGenericPlaceWord("협재 카페")).toBe(false);
    const cafes = [{ name: "카페", distance: 500 }, { name: "빵카페", distance: 10 }];
    expect(rankPlaces(cafes, "카페").map((h) => h.name)).toEqual(["빵카페", "카페"]);
  });
});

describe("생활 단어 정답 카드", () => {
  it("배출 품목 이름(규칙 파일 그대로)과 뒤에 붙은 말", () => {
    expect(answerTopic("스티로폼")).toEqual({ kind: "waste-item", itemId: "styrofoam" });
    expect(answerTopic("스티로폼 언제 버려")).toEqual({ kind: "waste-item", itemId: "styrofoam" });
    expect(answerTopic("플라스틱 배출 요일")).toEqual({ kind: "waste-item", itemId: "plastic" });
    expect(answerTopic("페트병 배출 요일")).toEqual({ kind: "waste-item", itemId: "plastic" });
    expect(coreWord("페트병 배출 요일")).toBe("페트병");
  });
  it("배출·장날·행사 묶음 낱말", () => {
    expect(answerTopic("쓰레기")).toEqual({ kind: "waste" });
    expect(answerTopic("클린하우스")).toEqual({ kind: "waste" });
    expect(answerTopic("장날")).toEqual({ kind: "market" });
    expect(answerTopic("오일장")).toEqual({ kind: "market" });
    expect(answerTopic("행사")).toEqual({ kind: "event" });
  });
  it("장소 이름에는 정답 카드를 띄우지 않는다", () => {
    expect(answerTopic("협재해수욕장")).toBeNull();
    expect(answerTopic("병원")).toBeNull();
    expect(answerTopic("동문시장")).toBeNull();
  });
});

describe("장소별 오늘의 조건", () => {
  const view = { windMax: 6.4, pop: 30 } as DayView;
  const warnings = { issuedAt: null, effectiveAt: null, items: [], preliminary: ["풍랑 예비특보 · 12월 19일 오전(06시~12시) : 제주도서부앞바다"] };
  const tide = { date: "2026-12-18", events: [{ time: "05:21", type: "high" as const, level: 200 }, { time: "11:18", type: "low" as const, level: 50 }, { time: "17:17", type: "high" as const, level: 210 }] };
  it("종류 고르기", () => {
    expect(placeKind("협재해수욕장", "해수욕장")).toBe("sea");
    expect(placeKind("새별오름", "오름")).toBe("mountain");
    expect(placeKind("세화민속오일시장", "전통시장")).toBe("market");
    expect(placeKind("에이프릴 노형점", "카페")).toBeNull();
  });
  it("바다: 바람·특보·물때", () => {
    expect(conditionParts("sea", { today: "2026-12-18", view, warnings, tide })).toEqual(["오늘 남은 시간 바람 최대 6.4m/s", "풍랑 예비특보(19일 오전)", "만조 05:21·17:17"]);
    expect(prelimCompact("풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 구역")).toBe("풍랑 예비특보(19일 새벽)");
    const two = { ...warnings, preliminary: ["풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 남서쪽먼바다", "풍랑 예비특보 · 12월 19일 오전(06시~12시) : 서부앞바다"] };
    expect(conditionParts("sea", { today: "2026-12-18", warnings: two })).toEqual(["풍랑 예비특보(19일 새벽·오전)"]);
  });
  it("오름: 바람·강수·육상 특보(풍랑은 빼고)", () => {
    expect(conditionParts("mountain", { today: "2026-12-18", view, warnings })).toEqual(["오늘 남은 시간 바람 최대 6.4m/s", "강수확률 30%", "특보 없음"]);
  });
  it("자료가 없으면 빈 줄(숨김), 먼 곳은 동네를 못 맞춤", () => {
    expect(conditionParts("sea", { today: "2026-12-18" })).toEqual([]);
    expect(weatherPlaceFor(null, null)).toBeNull();
    expect(weatherPlaceFor(37.5, 127.0)).toBeNull();
    expect(weatherPlaceFor(33.394, 126.2397)?.id).toBeTruthy();
  });
  it("시장: 오늘 장날 여부", () => {
    const m = marketForName("세화민속오일시장");
    expect(m?.name).toBe("세화오일시장");
    expect(marketForName("제주시민속오일장")?.name).toBe("제주민속오일시장");
    expect(marketForName("동문재래시장")).toBeNull();
    expect(conditionParts("market", { today: "2026-12-18", market: m })[0]).toMatch(/장날이에요|다음 장/);
  });
});

describe("본 장소에만 조건 줄", () => {
  it("부속시설은 종류 없음, 본 장소는 종류", async () => {
    const { placeKind, isFacility } = await import("@/lib/search/conditions");
    expect(placeKind("협재해수욕장", "여행 > 관광,명소 > 해수욕장")).toBe("sea");
    expect(placeKind("협재해수욕장 주차장", "교통,수송 > 교통시설 > 주차장")).toBeNull();
    expect(placeKind("협재해수욕장 샤워장", "여행 > 관광,명소 > 관광지부속시설")).toBeNull();
    expect(placeKind("협재해수욕장 화장실", "여행 > 공중화장실")).toBeNull();
    expect(placeKind("협재해변 야영장", "여행 > 야영,캠핑장")).toBeNull();
    expect(placeKind("오름식당", "음식점 > 한식")).toBeNull();
    expect(placeKind("천지연폭포", "여행 > 관광,명소 > 폭포")).toBe("attraction");
    expect(placeKind("제주항", "교통,수송 > 항구")).toBe("sea");
    expect(isFacility("성산일출봉", "여행 > 관광,명소 > 산")).toBe(false);
  });
  it("같은 동네·같은 조건이 이어지면 첫 결과에만", async () => {
    const { showConditionFlags } = await import("@/lib/search/conditions");
    expect(showConditionFlags(["sea|hallim", null, "sea|hallim", "mountain|hallim", "sea|hallim"])).toEqual([true, false, false, true, true]);
    expect(showConditionFlags([null, null])).toEqual([false, false]);
  });
});

describe("검색 주소 q 정리", () => {
  it("공백·제어 문자 정리, 300자 자르기, 이상한 값은 빈 문자열", async () => {
    const { cleanQuery } = await import("@/lib/search/keywords");
    expect(cleanQuery("  협재  해수욕장 ")).toBe("협재 해수욕장");
    expect(cleanQuery("a\u0000b\nc")).toBe("a b c");
    expect(cleanQuery("가".repeat(400))).toHaveLength(300);
    expect(cleanQuery(null)).toBe("");
    expect(cleanQuery("   ")).toBe("");
  });
});
