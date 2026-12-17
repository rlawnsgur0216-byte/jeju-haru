import { describe, expect, it } from "vitest";
import { checkGrounding } from "@/lib/agent/grounding";

const tool = JSON.stringify({
  date: "2026-12-17",
  now: { temp: 9.4, wind: 2.6 },
  days: [{ ymd: "2026-12-18", max: 11, min: 7, pop: 60, wind_max: 9 }],
  tide: { high: ["09:05", "21:30"], low: ["02:53", "15:18"] },
  markets: [{ name: "함덕오일시장", km: 16 }, { name: "제주민속오일시장", km: 3.2 }],
  disposal: "오후 3시부터 다음 날 오전 4시",
});
const evidence = ["[상황] 지금은 12월 17일(목) 오후 11시 4분", tool, "내일 함덕 가도 돼?"];

describe("checkGrounding: 근거에 있는 값은 통과", () => {
  it("도구 결과의 숫자·날짜·시장 이름", () => {
    const r = checkGrounding("12월 18일 최고 11°, 최저 7°, 강수확률 60%, 바람 최대 9m/s예요. 함덕오일시장은 약 16km예요.", evidence);
    expect(r).toEqual({ ok: true, missing: [] });
  });
  it("24시간 시각을 오전·오후로, 소수를 반올림", () => {
    expect(checkGrounding("만조는 오후 9시 30분, 간조는 오후 3시 18분이에요. 지금 9°, 바람 3m/s.", evidence).ok).toBe(true);
  });
  it("줄여 부른 시장 이름(함덕오일장)과 앞부분이 같은 이름", () => {
    expect(checkGrounding("함덕오일장이 열려요. 제주민속오일시장도 가까워요.", evidence).ok).toBe(true);
  });
  it("1~7 같은 작은 수와 119·112는 검사하지 않음", () => {
    expect(checkGrounding("3곳이 열려요. 위급하면 119에 연락하세요.", evidence).ok).toBe(true);
  });
});

describe("checkGrounding: 근거에 없는 값은 잡아냄", () => {
  it("지어낸 운영 시간·기온", () => {
    const r = checkGrounding("재활용도움센터는 오전 10시~오후 6시 40분에 열어요. 내일 최고 14.5°예요.", evidence);
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(expect.arrayContaining(["10", "40", "14.5"]));
  });
  it("자료에 없는 장소 이름", () => {
    const r = checkGrounding("세화민속오일시장이나 협재해수욕장에 가 보세요.", evidence);
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(["세화민속오일시장", "협재해수욕장"]);
  });
  it("앞선 답에 있던 값은 다시 말해도 통과(후속 질문)", () => {
    expect(checkGrounding("앞에서 말한 25km 거리예요.", [...evidence, "세화까지 약 25km예요."]).ok).toBe(true);
  });
});
