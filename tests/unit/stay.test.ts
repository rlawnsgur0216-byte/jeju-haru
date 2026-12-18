import { describe, expect, it } from "vitest";
import { careerLabel, checkStay, myMonth, parseStay, stayBounds, shiftYear, MONTH_AHEAD_DAYS } from "@/lib/stay";
import { CAREER_RE, validatePost } from "@/lib/community/posts";
import { addDays } from "@/lib/date";
import { placeById } from "@/lib/locations";

const noh = placeById("nohyeong")!;
const T = "2026-12-18";

describe("내 제주 설정 입력 검사(입도일만)", () => {
  it("비어 있으면 설정 안 함(오류 없음)", () => {
    expect(checkStay({ home: "", arrive: "" }, T)).toEqual({ stay: {}, errors: {} });
  });
  it("없는 날짜·모르는 동네·읽을 수 없는 값은 거절", () => {
    expect(checkStay({ home: "", arrive: "2026-02-30" }, T).errors.arrive).toBeTruthy();
    expect(checkStay({ home: "", arrive: "abc" }, T).errors.arrive).toBeTruthy();
    expect(checkStay({ home: "seoul", arrive: "" }, T).errors.home).toBeTruthy();
    expect(checkStay({ home: "", arrive: "", arriveBad: true }, T).errors.arrive).toMatch(/읽을 수 없어요/);
  });
  it("오래전 입도일도 받는다(1950년부터), 0001년 같은 오타와 1년 넘게 뒤는 거절", () => {
    expect(checkStay({ home: "", arrive: "2010-03-01" }, T).stay.arrive).toBe("2010-03-01");
    expect(checkStay({ home: "", arrive: "1950-01-01" }, T).stay.arrive).toBe("1950-01-01");
    expect(checkStay({ home: "", arrive: "1949-12-31" }, T).errors.arrive).toMatch(/1950-01-01부터 2027-12-18까지/);
    expect(checkStay({ home: "", arrive: "0001-01-01" }, T).errors.arrive).toMatch(/1950-01-01부터/);
    expect(checkStay({ home: "", arrive: "2027-12-18" }, T).stay.arrive).toBe("2027-12-18");
    expect(checkStay({ home: "", arrive: "2027-12-19" }, T).errors.arrive).toMatch(/2027-12-18까지/);
  });
  it("범위 계산: 2월 29일은 28일로", () => {
    expect(shiftYear("2028-02-29", 1)).toBe("2029-02-28");
    expect(stayBounds(T)).toEqual({ arriveMin: "1950-01-01", arriveMax: "2027-12-18" });
  });
  it("맞는 값은 그대로", () => {
    expect(checkStay({ home: "seongsan", arrive: "2026-12-01" }, T)).toEqual({ stay: { home: "seongsan", arrive: "2026-12-01" }, errors: {} });
  });
});

describe("저장 값이 깨져도 멈추지 않는다", () => {
  it("틀린 JSON·모양은 빈 설정, 틀린 칸만 버림, 예전 퇴도일은 버림", () => {
    for (const raw of [null, "", "{", "[]", "123", '"x"', "null"]) expect(parseStay(raw)).toEqual({});
    expect(parseStay('{"home":"seoul","arrive":"2026-02-30","depart":"2026-12-31"}')).toEqual({});
    expect(parseStay('{"home":"nohyeong","arrive":"2026-12-01","depart":"2026-12-31"}')).toEqual({ home: "nohyeong", arrive: "2026-12-01" });
    expect(parseStay('{"arrive":"0001-01-01"}')).toEqual({});
  });
});

describe("제주살이 경력 문구", () => {
  it("일·개월·년으로 뭉뚱그린다", () => {
    expect(careerLabel(undefined, T)).toBeNull();
    expect(careerLabel("2026-12-25", T)).toBeNull(); // 입도 전
    expect(careerLabel(T, T)).toBe("제주살이 1일째");
    expect(careerLabel("2026-11-19", T)).toBe("제주살이 30일째");
    expect(careerLabel("2026-11-18", T)).toBe("제주살이 2개월째"); // 31일째
    expect(careerLabel("2025-12-19", T)).toBe("제주살이 12개월째"); // 365일째
    expect(careerLabel("2025-12-18", T)).toBe("제주살이 2년째"); // 366일째
    expect(careerLabel("2010-03-01", T)).toBe("제주살이 17년째");
  });
  it("문구는 글 검사·DB 검사 모양과 맞는다", () => {
    for (const a of [T, "2026-11-01", "2025-01-01", "1950-01-01"]) expect(careerLabel(a, T)).toMatch(CAREER_RE);
    const post = { body: "좋았어요", tag_type: "free" as const, tag_ref: null, tag_name: null, visited_on: null, visibility: "public" as const, photos: [] };
    expect(validatePost({ ...post, jeju_career: "제주살이 3개월째" }, T)).toBeNull();
    expect(validatePost({ ...post, jeju_career: "2026-12-01부터" }, T)).toMatch(/경력/);
  });
});

describe("내 제주살이 카드", () => {
  it("입도일이 없으면 null", () => {
    expect(myMonth({}, T, noh)).toBeNull();
    expect(myMonth({ home: "nohyeong" }, T, noh)).toBeNull();
  });
  it("입도 N일째 · 앞으로 30일 장날", () => {
    const m = myMonth({ arrive: "2026-12-01" }, T, noh)!;
    expect(m.dayN).toBe(18);
    expect(m.untilArrive).toBeNull();
    expect(m.career).toBe("제주살이 18일째");
    expect(m.market).not.toBeNull();
    // 가까운 시장 장날을 직접 세어 비교(31일은 장이 서지 않음), 연말 넘김
    const days = Array.from({ length: MONTH_AHEAD_DAYS }, (_, i) => addDays(T, i)).filter((d) => {
      const day = Number(d.slice(8, 10));
      return day !== 31 && m.market!.days.includes(day % 10);
    });
    expect(m.markets).toBe(days.length);
  });
  it("입도 전: D-N, 장날은 입도일부터 센다", () => {
    const m = myMonth({ arrive: "2026-12-25" }, T, noh)!;
    expect(m.untilArrive).toBe(7);
    expect(m.dayN).toBeNull();
    expect(m.career).toBeNull();
  });
});
