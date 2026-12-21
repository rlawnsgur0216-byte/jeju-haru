import { describe, it, expect } from "vitest";
import { itemDays, wasteForDate, disposalNow, disposalWindow, ruleFor, wasteData, nextDayFor, type WasteFile } from "@/lib/waste";

// 2026-12-13(일) ~ 2026-12-19(토)
const WEEK: Record<string, { ok: string[]; no: string[] }> = {
  "2026-12-13": { ok: ["plastic", "vinyl"], no: ["paper", "nonburnable"] }, // 일
  "2026-12-14": { ok: ["plastic"], no: ["paper", "vinyl", "nonburnable"] }, // 월
  "2026-12-15": { ok: ["paper", "nonburnable"], no: ["plastic", "vinyl"] }, // 화
  "2026-12-16": { ok: ["plastic"], no: ["paper", "vinyl", "nonburnable"] }, // 수
  "2026-12-17": { ok: ["paper", "vinyl"], no: ["plastic", "nonburnable"] }, // 목
  "2026-12-18": { ok: ["plastic"], no: ["paper", "vinyl", "nonburnable"] }, // 금
  "2026-12-19": { ok: ["paper", "nonburnable"], no: ["plastic", "vinyl"] }, // 토
};

describe("요일별 배출 — 7일 전부", () => {
  for (const [date, exp] of Object.entries(WEEK)) {
    it(date, () => {
      const w = wasteForDate(date);
      const ok = w.allowed.map((i) => i.id);
      const no = w.notAllowed.map((i) => i.id);
      for (const id of exp.ok) expect(ok).toContain(id);
      for (const id of exp.no) expect(no).toContain(id);
      // 매일 품목
      for (const id of ["general", "food", "can", "glass", "styrofoam"]) expect(ok).toContain(id);
    });
  }
  it("표시용 칩은 같은 이름을 합친다", () => {
    const w = wasteForDate("2026-12-16");
    expect(w.allowedChips).toEqual(["일반·음식물", "캔·병", "스티로폼", "플라스틱"]);
    expect(w.notAllowedChips).toEqual(["종이", "비닐", "불연성"]);
    expect(w.badges).toEqual(["플"]);
  });
  it("주간 보드 글자 타일", () => {
    expect(wasteForDate("2026-12-17").badges).toEqual(["종", "비"]);
    expect(wasteForDate("2026-12-13").badges).toEqual(["플", "비"]);
  });
  it("다음 배출일", () => {
    expect(nextDayFor("paper", "2026-12-16")).toBe("2026-12-17");
    expect(nextDayFor("plastic", "2026-12-16")).toBe("2026-12-16");
  });
});

describe("배출 시간대 (자정 전후)", () => {
  it("수요일 23:59 KST → 수요일 규칙, 배출 가능", () => {
    const d = disposalNow(new Date("2026-12-16T14:59:00Z"));
    expect(d).toMatchObject({ date: "2026-12-16", status: "open" });
  });
  it("목요일 00:00 KST → 아직 수요일 배출 시간(전날 규칙)", () => {
    const d = disposalNow(new Date("2026-12-16T15:00:00Z"));
    expect(d).toMatchObject({ date: "2026-12-16", status: "open-overnight", today: "2026-12-17" });
  });
  it("목요일 04:00 KST → 목요일, 오후 3시 전이라 대기", () => {
    const d = disposalNow(new Date("2026-12-16T19:00:00Z"));
    expect(d).toMatchObject({ date: "2026-12-17", status: "before-open" });
  });
});

describe("규칙 파일이 바뀌면 결과가 바뀐다", () => {
  const changed: WasteFile = structuredClone(wasteData);
  changed.rules.push({
    ...structuredClone(wasteData.rules[0]),
    id: "always-2027",
    effective_from: "2027-03-01",
    schedule: Object.fromEntries(Object.keys(wasteData.rules[0].schedule).map((k) => [k, "daily" as const])),
  });
  it("시행일 전에는 기존 규칙", () => {
    expect(ruleFor("2027-02-28", "jeju-si", changed)!.id).toBe("jeju-weekday-current");
    expect(wasteForDate("2027-02-28", "jeju-si", changed).notAllowed.length).toBeGreaterThan(0);
  });
  it("시행일부터 새 규칙(상시 배출)", () => {
    const w = wasteForDate("2027-03-01", "jeju-si", changed);
    expect(w.rule!.id).toBe("always-2027");
    expect(w.notAllowed).toHaveLength(0);
  });
  it("규칙이 없는 날짜는 빈 결과", () => {
    expect(wasteForDate("2020-01-01").rule).toBeNull();
  });
});

describe("오늘 화면 요약 칩", () => {
  it("요일별 품목이 먼저, 매일 품목(스티로폼 포함)은 뒤", () => {
    expect(wasteForDate("2026-12-16").homeAllowedChips).toEqual(["플라스틱", "스티로폼", "캔·병", "일반·음식물"]);
    expect(wasteForDate("2026-12-15").homeAllowedChips).toEqual(["종이", "불연성", "스티로폼", "캔·병", "일반·음식물"]);
  });
});

describe("홈 배출 카드 문구(밤 12시 정각에 날짜가 바뀜)", () => {
  it("낮: 오늘 날짜와 다음 날 날짜를 그대로 쓴다", () => {
    const d = disposalWindow(new Date("2026-12-21T01:00:00Z")); // KST 21일 10:00
    expect(d).toMatchObject({ date: "2026-12-21", text: "21일 오후 3시부터 22일 오전 4시까지 배출 가능", overnight: null });
  });
  it("자정 정각부터 새 날짜, 오전 4시 전에는 전날 품목도 알린다", () => {
    const d = disposalWindow(new Date("2026-12-21T15:00:00Z")); // KST 22일 00:00
    expect(d.date).toBe("2026-12-22");
    expect(d.text).toBe("22일 오후 3시부터 23일 오전 4시까지 배출 가능");
    expect(d.overnight).toEqual({ date: "2026-12-21", label: "21일 품목" });
    expect(disposalWindow(new Date("2026-12-21T19:00:00Z")).overnight).toBeNull(); // KST 04:00
  });
  it("월말·연말 경계", () => {
    expect(disposalWindow(new Date("2026-12-31T03:00:00Z")).text).toBe("31일 오후 3시부터 1일 오전 4시까지 배출 가능");
    expect(disposalWindow(new Date("2026-12-31T15:30:00Z")).overnight).toEqual({ date: "2026-12-31", label: "31일 품목" });
  });
});

describe("품목별 배출 요일표(AI에게 주는 값)", () => {
  it("플라스틱은 월·수·금·일, 스티로폼은 매일, 페트병은 따로 없다", () => {
    const days = itemDays(wasteData.rules[0]);
    expect(days["플라스틱"]).toBe("월·수·금·일");
    expect(days["종이류"]).toBe("화·목·토");
    expect(days["스티로폼"]).toBe("매일");
    expect(JSON.stringify(wasteData)).not.toContain("페트");
  });
});
