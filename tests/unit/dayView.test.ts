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
  it("3.4m/s는 화면에 3m/s라서 3m/s 문구", () => {
    expect(describeWind(3.4)!.text).toBe("3m/s");
    expect(describeWind(3.4)!.feel).toBe(describeWind(3)!.feel);
    expect(describeWind(3)!.feel).toContain("얼굴에 바람");
  });
  it("같은 숫자면 같은 문구", () => {
    expect(describeWind(4.6)!.feel).toBe(describeWind(5)!.feel);
  });
  it("값이 없으면 null", () => {
    expect(describeWind(null)).toBeNull();
  });
});
