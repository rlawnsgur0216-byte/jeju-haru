import { describe, it, expect } from "vitest";
import { windFeel } from "@/lib/wind";

describe("바람 체감 설명", () => {
  it("없는 값은 null", () => {
    expect(windFeel(null)).toBeNull();
    expect(windFeel(undefined)).toBeNull();
    expect(windFeel(-1)).toBeNull();
  });
  it("구간 경계: 7.9는 4계급, 8.0부터 모자", () => {
    expect(windFeel(7.9)!.beaufort).toBe("4");
    expect(windFeel(8)!.feel).toContain("모자");
    expect(windFeel(10.8)!.feel).toContain("우산");
  });
  it("13.9는 특보 기준 아래, 14부터 강풍주의보 기준", () => {
    expect(windFeel(13.9)!.level).toBeNull();
    expect(windFeel(13.9)!.impact).toBeNull();
    const w = windFeel(14)!;
    expect(w.level).toBe("advisory");
    expect(w.impact).toContain("강풍주의보 기준(평균 14m/s)");
    expect(w.impact).toContain("결항");
  });
  it("21부터 강풍경보 기준", () => {
    expect(windFeel(20.9)!.level).toBe("advisory");
    expect(windFeel(21)!.level).toBe("warning");
    expect(windFeel(30)!.feel).toContain("외출");
  });
  it("0은 바람 거의 없음", () => {
    expect(windFeel(0)!.feel).toContain("거의");
  });
});

import { oneLiner } from "@/lib/oneLiner";
import { demoWeather } from "@/lib/weather/demo";
import { placeById } from "@/lib/locations";
describe("오늘의 한 줄에 특보 반영", () => {
  const w = demoWeather(placeById("nohyeong")!, new Date("2026-12-16T01:00:00Z"));
  it("특보가 있으면 맨 앞", () => {
    expect(oneLiner(w, ["강풍주의보", "풍랑주의보", "강풍주의보"]).text.startsWith("강풍주의보·풍랑주의보가 발효 중이에요.")).toBe(true);
  });
  it("없으면 그대로", () => {
    expect(oneLiner(w).text).not.toContain("발효");
  });
});
