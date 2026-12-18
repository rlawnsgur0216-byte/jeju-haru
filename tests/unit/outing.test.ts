import { describe, it, expect } from "vitest";
import { indoorTip, pickOuting, planToday, rateDay } from "@/lib/outing";
import { tideTrend } from "@/lib/sea/trend";
import { parsePreliminary } from "@/lib/sea/parse";
import type { DaySummary } from "@/lib/weather/types";

const day = (date: string, cond: DaySummary["cond"], pop: number | null, windMax: number | null, source: DaySummary["source"] = "short"): DaySummary => ({ date, cond, tmax: 12, tmin: 6, windMax, pop, source });

describe("나들이 좋은 날", () => {
  it("맑고 바람 약한 날이 가장 좋고, 비·강풍 날은 실내 추천 날", () => {
    const r = pickOuting(
      [
        day("2026-12-16", "rain", 60, 9),
        day("2026-12-17", "cloudy", 20, 9),
        day("2026-12-18", "clear", 10, 6),
        day("2026-12-19", "mostly-cloudy", 20, 12),
        day("2026-12-20", "clear", 10, null, "mid"),
      ],
      "2026-12-16",
    );
    expect(r.best?.date).toBe("2026-12-18");
    expect(r.indoor.map((a) => a.date)).toEqual(["2026-12-16", "2026-12-19"]);
    expect(r.best?.reasons).toEqual(["맑음", "강수 10%", "바람 6.0m/s"]);
  });
  it("지난 날짜와 자료 없는 날은 빼고, 모두 나쁘면 best 없음", () => {
    const r = pickOuting([day("2026-12-15", "clear", 0, 3), day("2026-12-16", "rain", 80, 5), day("2026-12-17", "unknown", null, null, "none")], "2026-12-16");
    expect(r.best).toBeNull();
    expect(r.rated).toBe(1);
  });
  it("강풍주의보 기준 바람은 맑아도 실내 추천(까닭: 바람)", () => {
    const r = rateDay(day("2026-12-18", "clear", 0, 15))!;
    expect(r.indoor).toBe(true);
    expect(r.indoorWhy).toBe("wind");
    expect(rateDay(day("2026-12-18", "rain", 80, 15))!.indoorWhy).toBe("wet");
  });
});

describe("물때 흐름", () => {
  const td = (date: string, hi: number, lo: number) => ({ date, events: [{ time: "03:00", type: "low" as const, level: lo }, { time: "09:00", type: "high" as const, level: hi }, { time: "15:00", type: "low" as const, level: lo + 10 }] });
  it("조차가 가장 큰 날과 작은 날", () => {
    const t = tideTrend([td("2026-12-16", 217, 95), td("2026-12-17", 240, 40), td("2026-12-18", 200, 120)])!;
    expect(t.most.date).toBe("2026-12-17");
    expect(t.most.range).toBe(200);
    expect(t.most.lows).toEqual(["03:00", "15:00"]);
    expect(t.least.date).toBe("2026-12-18");
  });
  it("자료가 3일보다 적으면 보여 주지 않음", () => {
    expect(tideTrend([td("2026-12-16", 217, 95)])).toBeNull();
  });
});

describe("예비특보 줄", () => {
  it("다른 지역이 섞인 줄은 제주만 남긴다", () => {
    expect(parsePreliminary("(1) 강풍 예비특보\r\no 12월 17일 오후(12시~18시) : 강원도(태백), 제주도(제주도산지, 제주도북부)\r\n(2) 대설 예비특보\r\no 12월 18일 : 강원도(고성)")).toEqual([
      "강풍 예비특보 · 12월 17일 오후(12시~18시) : 제주도(제주도산지, 제주도북부)",
    ]);
  });
});

describe("나들이: 실제 예보 모양(2026-12-16 노형동)", () => {
  it("바람을 아는 맑은 날(강수확률 30%)이 6일째 맑은 날보다 앞선다", () => {
    const r = pickOuting(
      [
        day("2026-12-16", "rain", 60, 8.6),
        day("2026-12-17", "rain", 60, 8.8),
        day("2026-12-18", "clear", 30, 5.9),
        day("2026-12-19", "rain", 60, 6.8),
        day("2026-12-20", "rain", 60, 7.4),
        day("2026-12-21", "mostly-cloudy", 30, null, "mid"),
        day("2026-12-22", "clear", 10, null, "mid"),
      ],
      "2026-12-16",
    );
    expect(r.best?.date).toBe("2026-12-18");
    expect(r.indoor.map((a) => a.date)).toEqual(["2026-12-16", "2026-12-17", "2026-12-19", "2026-12-20"]);
  });
});

describe("오늘 가기 좋은 곳", () => {
  const W = (name: string, kind: string) => ({ name, kind });
  it("맑고 바람 약하면 야외 추천", () => {
    const p = planToday({ cond: "clear", pop: 10, windMax: 4.6, warnings: [] });
    expect(p.mode).toBe("outdoor");
    // 지금 하늘(nowCond)이 없으면 "지금"·"오늘"을 붙이지 않는다(내일 이후 판단에 쓰일 때)
    expect(p.reason).toBe("맑음 · 강수확률 최대 10% · 바람 최대 4.6m/s");
    expect(planToday({ cond: "clear", nowCond: "clear", pop: 10, windMax: 4.6, warnings: [] }).reason).toBe("지금 맑음 · 오늘 강수확률 최대 10% · 바람 최대 4.6m/s");
    expect(p.seaNote).toBeNull();
  });
  it("바람 7m/s 이상이면 야외지만 낮은 오름·숲길", () => {
    expect(planToday({ cond: "clear", pop: 0, windMax: 8, warnings: [] }).tip).toContain("낮은 오름");
  });
  it("비 소식이면 피하라는 대신 실내 추천", () => {
    const p = planToday({ cond: "cloudy", nowCond: "rain", pop: 60, windMax: 6, warnings: [] });
    expect(p.mode).toBe("indoor");
    expect(p.tip).toContain("실내");
    expect(p.reason.startsWith("지금 비")).toBe(true);
  });
  it("바람 10m/s 이상이면 실내 추천", () => {
    expect(planToday({ cond: "clear", pop: 0, windMax: 11, warnings: [] }).mode).toBe("indoor");
  });
  it("호우·강풍 특보는 실내, 풍랑특보는 섬 배편만 주의", () => {
    expect(planToday({ cond: "clear", pop: 0, windMax: 5, warnings: [W("강풍주의보", "강풍")] }).reason).toBe("강풍주의보 발효 중");
    const sea = planToday({ cond: "clear", pop: 0, windMax: 5, warnings: [W("풍랑주의보", "풍랑")] });
    expect(sea.mode).toBe("outdoor");
    expect(sea.seaNote).toContain("섬 배편");
  });
  it("실내 추천 날 제안: 비와 바람이 다르다", () => {
    expect(indoorTip("wet")).toContain("실내 일정");
    expect(indoorTip("wind")).toContain("오름·해안 대신");
  });
});

describe("오늘 추천: 남은 오늘 기준", () => {
  it("지금 맑고 남은 시간 비 예보·강수확률이 낮으면 야외", () => {
    const p = planToday({ cond: "clear", nowCond: "clear", pop: 30, windMax: 5, wetFrom: null, warnings: [] });
    expect(p.mode).toBe("outdoor");
    expect(p.reason).toBe("지금 맑음 · 오늘 강수확률 최대 30% · 바람 최대 5.0m/s");
  });
  it("남은 시간에 비가 예보되면 실내, 근거에 시각을 적는다", () => {
    const p = planToday({ cond: "clear", nowCond: "clear", pop: 40, windMax: 5, wetFrom: "18시", warnings: [] });
    expect(p.mode).toBe("indoor");
    expect(p.reason).toContain("18시부터 비 예보");
  });
});
