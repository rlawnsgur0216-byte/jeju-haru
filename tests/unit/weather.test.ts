import { describe, it, expect } from "vitest";
import { toGrid } from "@/lib/weather/grid";
import { vilageBase, ncstBase, midTmFc, groupVilage, summarizeShortDay, midDay, condFromText, hourlySlots, slotLabel, earlyVilageBase, restOfToday } from "@/lib/weather/kma";
import { composeWeather } from "@/lib/weather/service";
import { demoWeather } from "@/lib/weather/demo";
import { placeById, PLACES } from "@/lib/locations";
import fixture from "../fixtures/kma-vilage.json";

describe("격자 변환", () => {
  it("서울 시청 → (60,127)", () => expect(toGrid(37.5665, 126.978)).toEqual({ nx: 60, ny: 127 }));
  it("제주시청 → (53,38)", () => expect(toGrid(33.4996, 126.5312)).toEqual({ nx: 53, ny: 38 }));
  it("모든 동네가 제주 격자 범위 안(북쪽 추자면 48 포함)", () => {
    for (const p of PLACES) {
      expect(p.nx).toBeGreaterThanOrEqual(46);
      expect(p.nx).toBeLessThanOrEqual(62);
      expect(p.ny).toBeGreaterThanOrEqual(30);
      expect(p.ny).toBeLessThanOrEqual(48);
    }
  });
});

const at = (kstIso: string) => new Date(kstIso + "+09:00");

describe("발표 시각", () => {
  it("단기예보: 10:24 → 08시 발표", () => expect(vilageBase(at("2026-12-16T10:24:00"))).toEqual({ date: "2026-12-16", time: "0800" }));
  it("단기예보: 11:09 → 아직 08시", () => expect(vilageBase(at("2026-12-16T11:09:00")).time).toBe("0800"));
  it("단기예보: 11:10 → 11시", () => expect(vilageBase(at("2026-12-16T11:10:00")).time).toBe("1100"));
  it("단기예보: 00:30 → 전날 23시", () => expect(vilageBase(at("2026-12-17T00:30:00"))).toEqual({ date: "2026-12-16", time: "2300" }));
  it("단기예보: 1월 1일 01:00 → 12월 31일 23시", () => expect(vilageBase(at("2027-01-01T01:00:00"))).toEqual({ date: "2026-12-31", time: "2300" }));
  it("초단기실황: 10:24 → 09시", () => expect(ncstBase(at("2026-12-16T10:24:00")).time).toBe("0900"));
  it("초단기실황: 00:10 → 전날 23시", () => expect(ncstBase(at("2026-12-17T00:10:00"))).toEqual({ date: "2026-12-16", time: "2300" }));
  it("중기예보: 17:00 → 전날 18시", () => expect(midTmFc(at("2026-12-16T17:00:00")).tmFc).toBe("202612151800"));
  it("중기예보: 19:00 → 당일 18시", () => expect(midTmFc(at("2026-12-16T19:00:00")).tmFc).toBe("202612161800"));
});

describe("응답 정리(fixture)", () => {
  const grid = groupVilage(fixture.response.body.items.item);
  it("일별 요약: 최고·최저·최대풍속", () => {
    const d = summarizeShortDay("2026-12-16", grid.get("2026-12-16")!)!;
    expect(d.tmax).toBe(11);
    expect(d.tmin).toBe(4);
    expect(d.windMax).toBe(12);
    expect(d.cond).toBe("mostly-cloudy");
  });
  it("시간대: 지금 + 24시간 안의 3시간 간격(예보 있는 칸만)", () => {
    const s = hourlySlots({ ymd: "2026-12-16", hour: 10 }, grid, { temp: 9, cond: "clear", wind: 11 });
    expect(s[0].label).toBe("지금");
    expect(s[1]).toMatchObject({ label: "12시", wind: 12 });
    // 마지막 칸은 24시간을 넘지 않는다(다음 날 09시까지)
    expect(s.every((x) => x.at <= "2026-12-17 10:00")).toBe(true);
  });
  it("시간대 이름: 다음 날 0시는 '내일 0시'", () => {
    expect(slotLabel(0, true)).toBe("내일 0시");
    expect(slotLabel(3, true)).toBe("3시");
    expect(slotLabel(21, false)).toBe("21시");
  });
  it("중기예보 텍스트 → 날씨", () => {
    expect(condFromText("흐리고 비")).toBe("rain");
    expect(condFromText("구름많음")).toBe("mostly-cloudy");
    const d = midDay("2026-12-20", "2026-12-15", { wf5Am: "맑음", wf5Pm: "구름많음", rnSt5Am: 10, rnSt5Pm: 20 }, { taMin5: 2, taMax5: 9 });
    expect(d).toMatchObject({ cond: "mostly-cloudy", tmin: 2, tmax: 9, pop: 20, windMax: null, source: "mid" });
  });
  it("전체 조합", () => {
    const p = placeById("nohyeong")!;
    const w = composeWeather(
      p,
      {
        ncst: [{ category: "T1H", obsrValue: "9.2" }, { category: "WSD", obsrValue: "11" }, { category: "PTY", obsrValue: "0" }],
        vilage: fixture.response.body.items.item,
        midLand: null,
        midTa: null,
        bases: { ncst: "2026-12-16 09:00", vilage: "2026-12-16 08:00", mid: "2026-12-15 18:00" },
      },
      at("2026-12-16T10:24:00"),
    );
    expect(w.mode).toBe("live");
    expect(w.now.temp).toBe(9);
    expect(w.daily).toHaveLength(7);
    expect(w.daily[0].source).toBe("short");
  });
  it("오늘 02시 발표 보충: 10:24엔 받고, 02:30·00:30엔 안 받음", () => {
    expect(earlyVilageBase(at("2026-12-16T10:24:00"))).toEqual({ date: "2026-12-16", time: "0200" });
    expect(earlyVilageBase(at("2026-12-16T02:30:00"))).toBeNull();
    expect(earlyVilageBase(at("2026-12-17T00:30:00"))).toBeNull();
  });
  it("저녁(최신 17시 발표)에도 오늘 최고·최저가 비지 않는다", () => {
    const items = fixture.response.body.items.item;
    const today = items.filter((i) => i.fcstDate === "20261216");
    const late = items.filter((i) => i.fcstDate !== "20261216" || i.fcstTime >= "1800");
    const early = [...today, { ...today[0], category: "TMN", fcstTime: "0600", fcstValue: "4.0" }];
    const raw = { ncst: [], midLand: null, midTa: null, bases: { ncst: "2026-12-16 19:00", vilage: "2026-12-16 17:00", mid: "2026-12-15 18:00" } };
    const p = placeById("nohyeong")!;
    const before = composeWeather(p, { ...raw, vilage: late }, at("2026-12-16T19:30:00"));
    expect(before.today.tmax).toBeNull(); // 보충 없으면 비는 문제 재현
    const w = composeWeather(p, { ...raw, vilage: late, vilageEarly: early }, at("2026-12-16T19:30:00"));
    expect(w.daily[0].source).toBe("short");
    expect(w.today).toEqual({ tmax: 11, tmin: 4 });
  });
});

describe("데모 날씨", () => {
  it("같은 날·동네면 같은 값, 7일, mode=demo", () => {
    const p = placeById("nohyeong")!;
    const a = demoWeather(p, at("2026-12-16T10:24:00"));
    const b = demoWeather(p, at("2026-12-16T10:50:00"));
    expect(a.mode).toBe("demo");
    expect(a.daily).toHaveLength(7);
    expect(a.daily[0]).toEqual(b.daily[0]);
    // 지금 + 24시간 안 3시간 간격 8칸(10시 → 12·15·18·21·0·3·6·9시)
    expect(a.hourly).toHaveLength(9);
    expect(a.hourly[5].label).toBe("내일 0시");
  });
});

import { windNoteFor } from "@/lib/weather/service";
describe("windNoteFor", () => {
  it("중기예보가 시작되는 날을 알려 준다", () => {
    const s = (n: number) => Array.from({ length: 7 }, (_, i) => ({ source: i < n ? "short" : "mid" }));
    expect(windNoteFor(s(4))).toContain("5일째부터");
    expect(windNoteFor(s(3))).toContain("4일째부터");
    expect(windNoteFor(s(7))).toContain("7일 모두");
  });
});

describe("남은 오늘(지금~자정)", () => {
  const item = (time: string, category: string, fcstValue: string) => ({ fcstDate: "20261217", fcstTime: time, category, fcstValue, baseDate: "20261217", baseTime: "0500", nx: 53, ny: 38 });
  const grid = groupVilage([
    item("0600", "POP", "60"),
    item("0600", "PTY", "1"),
    item("0600", "WSD", "9"),
    item("1500", "POP", "20"),
    item("1500", "PTY", "0"),
    item("1500", "WSD", "4"),
    item("1800", "POP", "30"),
    item("1800", "PTY", "0"),
    item("1800", "WSD", "5"),
  ] as never);
  it("이미 지난 새벽 비·강수확률·바람은 빼고 판단", () => {
    expect(restOfToday({ ymd: "2026-12-17", hour: 15 }, grid, { cond: "clear", wind: 3 })).toEqual({ pop: 30, windMax: 5, windMaxAt: expect.any(String), wetFrom: null });
  });
  it("아침에는 새벽 6시 비가 남은 시간에 들어간다", () => {
    expect(restOfToday({ ymd: "2026-12-17", hour: 5 }, grid, { cond: "clear", wind: 3 })).toEqual({ pop: 60, windMax: 9, windMaxAt: expect.any(String), wetFrom: "6시" });
  });
});
