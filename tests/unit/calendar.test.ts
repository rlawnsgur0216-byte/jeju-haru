import { describe, expect, it } from "vitest";
import { buildCalendar, calendarUrl, foldLine, parseCalQuery } from "@/lib/calendar";
import type { JejuEvent } from "@/lib/events/types";

const q = (s: string) => parseCalQuery(new URLSearchParams(s));
const now = new Date("2026-12-18T03:00:00Z");

describe("캘린더 구독 주소 검사", () => {
  it("잘못된 값은 오류", () => {
    for (const bad of ["", "place=seoul", "place=nohyeong&inc=waste,foo", "place=nohyeong&inc=", "place=nohyeong&mk=없는시장", "place=nohyeong&ev=<script>", "place=nohyeong&lat=33.4", "place=nohyeong&name=김"]) {
      expect("error" in q(bad), bad).toBe(true);
    }
  });
  it("기본값: 배출·장날, 가까운 시장 최대 3곳(15km 안)", () => {
    const r = q("place=nohyeong");
    if ("error" in r) throw new Error(r.error);
    expect(r.include).toEqual(["waste", "market"]);
    expect(r.markets.length).toBeGreaterThan(0);
    expect(r.markets.length).toBeLessThanOrEqual(3);
  });
  it("주소 만들기: 기본 항목이면 inc 생략, 이름·좌표는 없음", () => {
    expect(calendarUrl("https://x.app", { place: "nohyeong", include: ["waste", "market"] })).toBe("https://x.app/api/calendar?place=nohyeong");
    const u = calendarUrl("https://x.app", { place: "seongsan", include: ["waste", "market", "event"], markets: ["a", "b"], events: ["culture-1"] });
    expect(u).toBe("https://x.app/api/calendar?place=seongsan&inc=waste,market,event&mk=a,b&ev=culture-1");
  });
});

describe("캘린더 본문", () => {
  it("배출·장날·관심 행사가 들어가고 출처·확인일이 붙는다", () => {
    const r = q("place=nohyeong&inc=waste,market,event&ev=culture-9");
    if ("error" in r) throw new Error(r.error);
    const ev: JejuEvent[] = [
      { id: "culture-9", title: "송년음악회", start: "2026-12-20", end: "2026-12-21", addr: "제주아트센터", tel: null, link: "https://example.com/x", linkType: "official" },
      { id: "culture-10", title: "안 고른 행사", start: "2026-12-20", end: "2026-12-20", addr: null, tel: null, link: "https://example.com/y" },
    ];
    const ics = buildCalendar(r, "2026-12-18", now, ev);
    const flat = ics.replace(/\r\n /g, "");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect(flat).toContain("SUMMARY:배출: ");
    expect(flat).toContain("DTSTART;VALUE=DATE:20261218");
    expect(flat).toMatch(/SUMMARY:장날: .+오일시장/);
    expect(flat).toContain("SUMMARY:행사: 송년음악회");
    expect(flat).toContain("DTEND;VALUE=DATE:20261222");
    expect(flat).not.toContain("안 고른 행사");
    expect(flat).toMatch(/확인됨 · 마지막 확인 \d{4}-\d{2}-\d{2}/);
    // 모든 줄이 75바이트 이하
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("연말을 넘어 60일치, 날짜는 서울 기준", () => {
    const r = q("place=jungmun&inc=waste");
    if ("error" in r) throw new Error(r.error);
    const flat = buildCalendar(r, "2026-12-31", now).replace(/\r\n /g, "");
    expect(flat).toContain("DTSTART;VALUE=DATE:20261228");
    expect(flat).toContain("DTSTART;VALUE=DATE:20270101");
    expect(flat).toContain("DTSTART;VALUE=DATE:20270301");
    expect(flat).not.toContain("DTSTART;VALUE=DATE:20270302");
  });
  it("줄 접기는 한글을 자르지 않는다", () => {
    const long = "DESCRIPTION:" + "제주".repeat(60);
    const folded = foldLine(long);
    expect(folded.replace(/\r\n /g, "")).toBe(long);
  });
});
