import { describe, it, expect } from "vitest";
import { kst, addDays, range, formatRange, monthGrid, dayOfWeek, shiftMonth, formatLong } from "@/lib/date";

describe("KST 날짜", () => {
  it("UTC 14:59 = KST 23:59 (같은 날)", () => {
    const k = kst(new Date("2026-12-16T14:59:00Z"));
    expect(k.ymd).toBe("2026-12-16");
    expect(k.hour).toBe(23);
    expect(k.minute).toBe(59);
  });
  it("UTC 15:00 = KST 다음 날 00:00", () => {
    const k = kst(new Date("2026-12-16T15:00:00Z"));
    expect(k.ymd).toBe("2026-12-17");
    expect(k.hour).toBe(0);
    expect(k.dow).toBe(4); // 목
  });
  it("연말 자정: 12/31 23:59 → 1/1 00:00", () => {
    expect(kst(new Date("2026-12-31T14:59:00Z")).ymd).toBe("2026-12-31");
    expect(kst(new Date("2026-12-31T15:00:00Z")).ymd).toBe("2027-01-01");
  });
  it("요일 계산", () => {
    expect(dayOfWeek("2026-12-16")).toBe(3); // 수
    expect(formatLong("2026-12-16")).toBe("12월 16일 수요일");
  });
});

describe("주간 범위", () => {
  it("월말을 넘는다", () => {
    expect(range("2026-11-28", 7)).toEqual([
      "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04",
    ]);
  });
  it("연말을 넘는다", () => {
    const w = range("2026-12-29", 7);
    expect(w.at(-1)).toBe("2027-01-04");
    expect(formatRange(w[0], w.at(-1)!)).toBe("12월 29일 – 1월 4일");
  });
  it("2월 윤년/평년", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
});

describe("달력 격자", () => {
  it("2026년 12월은 화요일 시작, 5주", () => {
    const g = monthGrid(2026, 12);
    expect(g).toHaveLength(5);
    expect(g[0][0]).toEqual({ ymd: "2026-11-29", inMonth: false });
    expect(g[0][2]).toEqual({ ymd: "2026-12-01", inMonth: true });
    expect(g.at(-1)!.at(-1)!.ymd).toBe("2027-01-02");
  });
  it("월 이동은 연도를 넘는다", () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
  });
});

describe("밖에서 들어온 날짜 검사(toValidYmd)", () => {
  it("달력에 있는 날만 통과", async () => {
    const { toValidYmd } = await import("@/lib/date");
    expect(toValidYmd("2026-12-18")).toBe("2026-12-18");
    expect(toValidYmd("2028-02-29")).toBe("2028-02-29");
    for (const bad of ["2026-02-30", "2026-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "abc", "2026-1-1", "", null, undefined, 20261218, "1999-12-31"]) {
      expect(toValidYmd(bad)).toBeNull();
    }
  });
});

describe("장터 달력 5주 한 판(rollingGrid)", () => {
  it("이번 주 일요일부터 35일, 지난 날 표시, 다음 달 초까지", async () => {
    const { rollingGrid } = await import("@/lib/date");
    const g = rollingGrid("2026-12-21");
    expect(g).toHaveLength(5);
    expect(g[0][0].ymd).toBe("2026-12-20");
    expect(g[0][0].past).toBe(true);
    expect(g[0][1].past).toBe(false);
    expect(g[4][6].ymd).toBe("2027-01-23");
    const flat = g.flat();
    expect(flat.filter((d) => d.monthStart).map((d) => d.ymd)).toEqual(["2026-12-20", "2027-01-01"]);
  });
  it("오늘이 일요일이면 그날부터, 월말·윤년 경계", async () => {
    const { rollingGrid } = await import("@/lib/date");
    const g = rollingGrid("2028-02-27");
    expect(g[0][0].ymd).toBe("2028-02-27");
    expect(g.flat().some((d) => d.ymd === "2028-02-29")).toBe(true);
    expect(g.flat().find((d) => d.ymd === "2028-03-01")?.monthStart).toBe(true);
  });
});
