import { describe, expect, it } from "vitest";
import { buildCalendar, calendarUrl, eventIcs, eventSpan, foldLine, googleEventUrl, parseCalQuery } from "@/lib/calendar";
import type { JejuEvent } from "@/lib/events/types";
import { NEARBY_KM, splitNearby, marketData } from "@/lib/markets";
import { placeById } from "@/lib/locations";

const q = (s: string) => parseCalQuery(new URLSearchParams(s));
const now = new Date("2026-12-18T03:00:00Z");
const ok = (s: string) => {
  const r = q(s);
  if ("error" in r) throw new Error(r.error);
  return r;
};

describe("캘린더 구독 주소 검사", () => {
  it("잘못된 값은 오류(400)", () => {
    for (const bad of ["place=seoul", "inc=waste,foo", "markets=없는시장", "markets=jungmun,nope", "mk=없는시장", "ev=<script>", "lat=33.4", "name=김", "markets=" + Array.from({ length: 11 }, (_, i) => ["jeju-minsok", "seogwipo-hyangto", "hallim", "goseong", "seongsan", "sehwa", "daejeong", "hamdeok", "jungmun", "pyoseon", "x"][i]).join(",")]) {
      expect("error" in q(bad), bad).toBe(true);
    }
  });
  it("예전 주소 호환: inc=waste는 조용히 무시, 가까운 시장 기본값은 없음", () => {
    const r = ok("place=nohyeong&inc=waste");
    expect(r.markets).toEqual([]);
    expect(r.eventIds).toEqual([]);
    expect(ok("place=nohyeong").markets).toEqual([]);
  });
  it("시장 코드: 중복 합치기, mk(예전)와 markets(새)를 함께 받음", () => {
    expect(ok("markets=jungmun,jungmun,hallim").markets.map((m) => m.id)).toEqual(["jungmun", "hallim"]);
    expect(ok("mk=sehwa").markets.map((m) => m.id)).toEqual(["sehwa"]);
  });
  it("주소 만들기: 시장 코드만, 없으면 null", () => {
    expect(calendarUrl("https://x.app", [])).toBeNull();
    expect(calendarUrl("https://x.app", ["jungmun", "hallim", "jungmun"])).toBe("https://x.app/api/calendar?markets=hallim,jungmun");
  });
});

describe("캘린더 본문", () => {
  it("하트 누른 시장 장날만, 배출 없음, 출처·확인일, 지난 날짜 없음", () => {
    const flat = buildCalendar(ok("markets=jungmun&inc=waste"), "2026-12-18", now).replace(/\r\n /g, "");
    expect(flat.startsWith("BEGIN:VCALENDAR")).toBe(true);
    expect(flat).not.toContain("배출");
    expect(flat).toMatch(/SUMMARY:장날: 중문오일시장/);
    expect(flat).toMatch(/확인됨 · 마지막 확인 \d{4}-\d{2}-\d{2}|확인 필요 · 마지막 확인/);
    for (const m of flat.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)) expect(m[1] >= "20261218").toBe(true);
    for (const line of buildCalendar(ok("markets=jungmun"), "2026-12-18", now).split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("시장이 없으면 빈 캘린더(오류 아님)", () => {
    const flat = buildCalendar(ok(""), "2026-12-18", now);
    expect(flat).toContain("BEGIN:VCALENDAR");
    expect(flat).not.toContain("BEGIN:VEVENT");
  });
  it("예전 주소의 관심 행사: 진행 중이면 오늘부터, 끝났으면 뺌", () => {
    const ev: JejuEvent[] = [
      { id: "culture-9", title: "송년음악회", start: "2026-12-10", end: "2026-12-21", addr: "제주아트센터", tel: null, link: "https://example.com/x", linkType: "official" },
      { id: "culture-8", title: "끝난 전시", start: "2026-12-01", end: "2026-12-17", addr: null, tel: null, link: "https://example.com/y" },
    ];
    const flat = buildCalendar(ok("ev=culture-9,culture-8"), "2026-12-18", now, ev).replace(/\r\n /g, "");
    expect(flat).toContain("SUMMARY:행사: 송년음악회");
    expect(flat).toContain("DTSTART;VALUE=DATE:20261218");
    expect(flat).toContain("DTEND;VALUE=DATE:20261222");
    expect(flat).not.toContain("끝난 전시");
  });
  it("연말을 넘어 60일치, 날짜는 서울 기준", () => {
    const flat = buildCalendar(ok("markets=jungmun"), "2026-12-31", now).replace(/\r\n /g, "");
    expect(flat).toContain("DTSTART;VALUE=DATE:20270103"); // 3·8일장
    expect(flat).toContain("DTSTART;VALUE=DATE:20270228");
    expect(flat).not.toContain("DTSTART;VALUE=DATE:20261228");
  });
  it("줄 접기는 한글을 자르지 않는다", () => {
    const long = "DESCRIPTION:" + "제주".repeat(60);
    expect(foldLine(long).replace(/\r\n /g, "")).toBe(long);
  });
});

describe("행사 하나 캘린더에 추가", () => {
  const e: JejuEvent = { id: "tour-1", title: "제주 겨울 축제, 2026", start: "2026-12-15", end: "2026-12-20", addr: "제주시 탑동", tel: null, link: "https://example.com/f" };
  it("진행 중이면 오늘부터 끝나는 날까지(.ics·구글 둘 다)", () => {
    expect(eventSpan(e, "2026-12-18")).toEqual({ start: "2026-12-18", end: "2026-12-20" });
    const ics = eventIcs(e, "2026-12-18", now)!.replace(/\r\n /g, "");
    expect(ics).toContain("SUMMARY:행사: 제주 겨울 축제\\, 2026");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261218");
    expect(ics).toContain("DTEND;VALUE=DATE:20261221");
    expect(ics).toContain("LOCATION:제주시 탑동");
    expect(ics).not.toContain("REFRESH-INTERVAL");
    const g = new URL(googleEventUrl(e, "2026-12-18")!);
    expect(g.searchParams.get("dates")).toBe("20261218/20261221");
    expect(g.searchParams.get("text")).toBe("제주 겨울 축제, 2026");
  });
  it("끝난 행사는 만들지 않음", () => {
    expect(eventIcs(e, "2026-12-21", now)).toBeNull();
    expect(googleEventUrl(e, "2026-12-21")).toBeNull();
  });
});

describe("가까운 시장 기준 하나(NEARBY_KM)", () => {
  it("반경 안 목록과 가장 가까운 한 곳", () => {
    const all = marketData.markets.map((market) => ({ market }));
    const r = splitNearby(all, placeById("nohyeong")!);
    expect(r.near.every((x) => x.km != null && x.km <= NEARBY_KM)).toBe(true);
    expect(r.nearest?.market.id).toBe(r.all[0].market.id);
    const far = splitNearby(all.filter((x) => x.market.id === "jungmun"), placeById("gujwa") ?? placeById("seongsan")!);
    expect(far.near).toEqual([]);
    expect(far.nearest?.market.id).toBe("jungmun");
  });
});
