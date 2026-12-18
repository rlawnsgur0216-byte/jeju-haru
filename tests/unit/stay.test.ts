import { describe, expect, it } from "vitest";
import { checkStay, myMonth, parseStay } from "@/lib/stay";
import { placeById } from "@/lib/locations";

const noh = placeById("nohyeong")!;
const T = "2026-12-18";

describe("내 제주 설정 입력 검사", () => {
  it("비어 있으면 설정 안 함(오류 없음)", () => {
    expect(checkStay({ home: "", arrive: "", depart: "" }, T)).toEqual({ stay: {}, errors: {} });
  });
  it("없는 날짜·순서 오류·너무 긴 기간·모르는 동네는 거절", () => {
    expect(checkStay({ home: "", arrive: "2026-02-30", depart: "" }, T).errors.arrive).toBeTruthy();
    expect(checkStay({ home: "", arrive: "", depart: "2026-13-01" }, T).errors.depart).toBeTruthy();
    expect(checkStay({ home: "", arrive: "2026-12-20", depart: "2026-12-10" }, T).errors.depart).toMatch(/빨라요/);
    expect(checkStay({ home: "", arrive: "2026-01-01", depart: "2027-06-01" }, T).errors.depart).toMatch(/1년 안/);
    expect(checkStay({ home: "seoul", arrive: "", depart: "" }, T).errors.home).toBeTruthy();
    expect(checkStay({ home: "", arrive: "abc", depart: "" }, T).errors.arrive).toBeTruthy();
  });
  it("극단적인 연도·범위 밖 날짜는 이유와 함께 거절", () => {
    expect(checkStay({ home: "", arrive: "0001-01-01", depart: "" }, T).errors.arrive).toMatch(/2025-12-18 ~ 2027-12-18/);
    expect(checkStay({ home: "", arrive: "", depart: "9999-12-31" }, T).errors.depart).toMatch(/2025-12-18 ~ 2028-12-18/);
    expect(checkStay({ home: "", arrive: "2026-12-01", depart: "9999-12-31" }, T).errors.depart).toMatch(/2027-12-01까지/);
    expect(checkStay({ home: "", arrive: "2025-12-17", depart: "" }, T).errors.arrive).toMatch(/1년 전부터 1년 뒤/);
    expect(checkStay({ home: "", arrive: "2027-12-19", depart: "" }, T).errors.arrive).toMatch(/2025-12-18 ~ 2027-12-18/);
    expect(checkStay({ home: "", arrive: "2025-12-18", depart: "" }, T).stay.arrive).toBe("2025-12-18");
    expect(checkStay({ home: "", arrive: "2026-12-01", depart: "2027-12-02" }, T).errors.depart).toMatch(/2027-12-01까지/);
    expect(checkStay({ home: "", arrive: "", depart: "", arriveBad: true }, T).errors.arrive).toMatch(/읽을 수 없어요/);
  });
  it("범위 계산: 2월 29일은 28일로", async () => {
    const { stayBounds, shiftYear } = await import("@/lib/stay");
    expect(shiftYear("2028-02-29", 1)).toBe("2029-02-28");
    expect(stayBounds(T, "2026-12-01")).toEqual({ arriveMin: "2025-12-18", arriveMax: "2027-12-18", departMin: "2026-12-01", departMax: "2027-12-01" });
  });
  it("맞는 값은 그대로", () => {
    expect(checkStay({ home: "seongsan", arrive: "2026-12-01", depart: "2026-12-31" }, T)).toEqual({ stay: { home: "seongsan", arrive: "2026-12-01", depart: "2026-12-31" }, errors: {} });
  });
});

describe("저장 값이 깨져도 멈추지 않는다", () => {
  it("틀린 JSON·모양은 빈 설정, 틀린 칸만 버림", () => {
    for (const raw of [null, "", "{", "[]", "123", '"x"', "null"]) expect(parseStay(raw)).toEqual({});
    expect(parseStay('{"home":"seoul","arrive":"2026-02-30","depart":"2026-12-31"}')).toEqual({ depart: "2026-12-31" });
    expect(parseStay('{"arrive":"2026-12-20","depart":"2026-12-10"}')).toEqual({ arrive: "2026-12-20" });
  });
});

describe("내 한 달", () => {
  it("설정이 없으면 null", () => {
    expect(myMonth({}, "2026-12-18", noh)).toBeNull();
  });
  it("입도 N일째 · 남은 장날 · 남은 주말 · 퇴도 D-N", () => {
    const m = myMonth({ arrive: "2026-12-01", depart: "2026-12-31" }, "2026-12-18", noh)!;
    expect(m.dayN).toBe(18);
    expect(m.untilDepart).toBe(13);
    // 12/18(금)~12/31(목): 주말은 19·20, 26·27 → 2번
    expect(m.weekends).toBe(2);
    expect(m.market).not.toBeNull();
    // 가까운 시장 장날을 직접 세어 비교(31일은 장이 서지 않음)
    const days = Array.from({ length: 14 }, (_, i) => 18 + i).filter((d) => d !== 31 && m.market!.days.includes(d % 10));
    expect(m.markets).toBe(days.length);
  });
  it("일요일만 걸친 주말도 한 번, 연말 넘김", () => {
    const m = myMonth({ arrive: "2026-12-20", depart: "2027-01-03" }, "2026-12-20", noh)!;
    // 12/20(일), 12/26·27, 1/2·3 → 3번
    expect(m.weekends).toBe(3);
    expect(m.untilDepart).toBe(14);
  });
  it("입도 전·퇴도 후", () => {
    expect(myMonth({ arrive: "2026-12-25" }, "2026-12-18", noh)!.untilArrive).toBe(7);
    const ended = myMonth({ arrive: "2026-11-01", depart: "2026-11-30" }, "2026-12-18", noh)!;
    expect(ended.ended).toBe(true);
    expect(ended.untilDepart).toBeNull();
  });
});
