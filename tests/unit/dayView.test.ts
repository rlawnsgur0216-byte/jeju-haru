import { describe, it, expect } from "vitest";
import { dayViews, todayView } from "@/lib/weather/dayView";
import { demoWeather } from "@/lib/weather/demo";
import { placeById } from "@/lib/locations";
import { planFromView, rateDay } from "@/lib/outing";
import { describeWind } from "@/lib/wind";
import { runTool } from "@/lib/agent/tools";
import type { WeatherPayload } from "@/lib/weather/types";

const now = new Date("2026-12-17T16:15:00+09:00");

// 실제로 어긋났던 모양(2026-12-17 노형동): 하루 요약은 새벽 비 때문에 "비·60%·9m/s", 지금부터 자정까지는 구름많음·20%·5m/s
function realistic(): WeatherPayload {
  const w = demoWeather(placeById("nohyeong")!, now);
  w.now = { ...w.now, cond: "mostly-cloudy", wind: 5.3 };
  w.daily[0] = { ...w.daily[0], cond: "rain", pop: 60, windMax: 9.2 };
  w.rest = { pop: 20, windMax: 5.3, wetFrom: null };
  return w;
}

describe("하루 보기: 홈·주간·물어보기가 같은 오늘", () => {
  it("오늘은 지금 하늘 + 지금부터 자정까지", () => {
    const v = todayView(realistic(), now)!;
    expect(v.isToday).toBe(true);
    expect(v.basis).toBe("rest");
    expect(v.cond).toBe("mostly-cloudy");
    expect(v.pop).toBe(20);
    expect(v.windMax).toBe(5.3);
  });
  it("내일부터는 하루 요약 그대로", () => {
    const w = realistic();
    const v = dayViews(w, now)[1];
    expect(v.basis).toBe("day");
    expect(v.cond).toBe(w.daily[1].cond);
    expect(v.pop).toBe(w.daily[1].pop);
  });
  it("주간 '오늘' 칸과 홈 추천이 같은 판단(야외)", () => {
    const v = todayView(realistic(), now)!;
    expect(planFromView(v, []).mode).toBe("outdoor");
    expect(rateDay(v)!.indoor).toBe(false);
  });
  it("남은 시간에 비가 오면 홈·주간 모두 실내", () => {
    const w = realistic();
    w.rest = { pop: 70, windMax: 5, wetFrom: "18시" };
    const v = todayView(w, now)!;
    expect(planFromView(v, []).mode).toBe("indoor");
    expect(rateDay(v)!.indoor).toBe(true);
  });
  it("물어보기 날씨 도구의 오늘도 홈과 같은 값(키 없는 데모 날씨로)", async () => {
    const place = placeById("nohyeong")!;
    const r = await runTool("get_weather", { days: 3 }, { now, defaultPlace: place });
    const tool = JSON.parse(r.content).daily[0];
    const home = todayView(demoWeather(place, now), now)!;
    expect(tool.cond_id).toBe(home.cond);
    expect(tool.pop).toBe(home.pop);
    expect(tool.wind_max_ms).toBe(Math.round(home.windMax!));
    expect(tool.wind_feel).toBe(describeWind(home.windMax)!.feel);
  });
});

describe("바람 문구: 보여 주는 숫자로 고른다", () => {
  it("반올림 없이 소수 한 자리로, 그 숫자로 문구", () => {
    expect(describeWind(3.4)!.text).toBe("3.4m/s");
    expect(describeWind(3.4)!.feel).toContain("나뭇잎");
    expect(describeWind(3)!.text).toBe("3.0m/s");
    expect(describeWind(3)!.feel).toContain("얼굴에 바람");
    expect(describeWind(3.36)!.text).toBe("3.4m/s");
  });
  it("같은 숫자면 같은 문구", () => {
    expect(describeWind(4.6)!.feel).toBe(describeWind(5)!.feel);
  });
  it("기준을 글자로: 지금 · 오늘 남은 시간 최대", async () => {
    const { windBasisText, windText } = await import("@/lib/wind");
    expect(windBasisText(2.5, 4.8)).toBe("지금 2.5m/s · 오늘 남은 시간 최대 4.8m/s");
    expect(windBasisText(null, 4.8)).toBe("오늘 남은 시간 최대 4.8m/s");
    expect(windBasisText(null, null)).toBeNull();
    expect(windBasisText(2.3, 5, "22시")).toBe("지금 2.3m/s · 오늘 남은 시간 최대 5.0m/s(22시 무렵)");
    expect(windText(5)).toBe("5.0m/s");
  });
  it("값이 없으면 null", () => {
    expect(describeWind(null)).toBeNull();
  });
});

describe("비 구간(AI 날씨 요약)", () => {
  it("이어지는 비 예보를 한 구간으로, 시작·마지막·그친 뒤 첫 시각", async () => {
    const { rainPeriods } = await import("@/lib/weather/dayView");
    const tl = [
      { at: "2026-12-19 15:00", cond: "cloudy", pop: 30 },
      { at: "2026-12-19 18:00", cond: "rain", pop: 60 },
      { at: "2026-12-19 21:00", cond: "rain", pop: 80 },
      { at: "2026-12-20 00:00", cond: "mostly-cloudy", pop: 30 },
      { at: "2026-12-20 03:00", cond: "shower", pop: 60 },
    ];
    expect(rainPeriods(tl)).toEqual([
      { start: "2026-12-19 18:00", last_wet: "2026-12-19 21:00", dry_from: "2026-12-20 00:00", pop_max: 80 },
      { start: "2026-12-20 03:00", last_wet: "2026-12-20 03:00", dry_from: null, pop_max: 60 },
    ]);
    expect(rainPeriods([])).toEqual([]);
  });
});

describe("오늘의 한 줄: 남은 시간 최대 풍속 기준", () => {
  it("지금 2.5m/s라도 남은 시간 최대를 말하고 '잔잔'이라 하지 않음", async () => {
    const { oneLiner } = await import("@/lib/oneLiner");
    const w = { hourly: [{ label: "지금", at: "x", cond: "clear", temp: 10, wind: 2.5 }], daily: [{ windMax: 6 }], rest: { pop: 10, windMax: 4.8, wetFrom: null }, today: { tmax: 11, tmin: 7 } } as never;
    const t = oneLiner(w).text;
    expect(t).toContain("최대 4.8m/s");
    expect(t).not.toContain("잔잔");
  });
});
