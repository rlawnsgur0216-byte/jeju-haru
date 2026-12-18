import { describe, expect, it } from "vitest";
import { preliminaryShort, warningSentence, wrongPremise } from "@/lib/sea/warnText";
import type { WarningData } from "@/lib/sea/types";

const none: WarningData = { issuedAt: null, effectiveAt: null, items: [], preliminary: [] };
const pre: WarningData = { ...none, preliminary: ["풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 제주도앞바다(제주도서부앞바다)"] };
const wind: WarningData = { ...none, items: [{ name: "강풍주의보", kind: "강풍", level: "주의보", areas: ["제주도북부"] }] };

describe("특보 문장", () => {
  it("발효 중인 특보가 없어도 예비특보는 꼭 말한다", () => {
    expect(warningSentence(none)).toBe("지금 제주에 발효 중인 기상특보는 없어요.");
    expect(warningSentence(pre)).toBe("지금 제주에 발효 중인 기상특보는 없어요. 다만 12월 19일 새벽(00시~06시) 풍랑 예비특보(제주도앞바다(제주도서부앞바다))가 예고돼 있어요.");
    expect(warningSentence(wind)).toContain("강풍주의보(제주도북부)가 발효 중");
    expect(warningSentence(null)).toBeNull();
  });
  it("예비특보 줄 모양이 달라도 그대로 쓴다", () => {
    expect(preliminaryShort("이상한 줄")).toBe("이상한 줄");
  });
  it("사용자가 말한 특보가 실제로 없으면 바로잡을 종류를 돌려준다", () => {
    expect(wrongPremise("태풍 주의보 중인데 낚시해도 돼?", pre)).toBe("태풍");
    expect(wrongPremise("강풍주의보라던데 오름 가도 돼?", wind)).toBeNull();
    expect(wrongPremise("특보 떴는데 배 타도 돼?", none)).toBe("특보");
    expect(wrongPremise("갯바위 낚시해도 돼?", none)).toBeNull();
  });
});

describe("예비특보 구역 짧게", () => {
  it("괄호 안 자세한 구역, 안쪽·바깥 먼바다는 하나로", async () => {
    const { prelimArea, prelimParts } = await import("../../lib/sea/warnText");
    expect(prelimArea("풍랑 예비특보 · 12월 19일 오전(09시~12시) : 제주도앞바다(제주도서부앞바다)")).toBe("서부 앞바다");
    expect(prelimArea("풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 제주도남서쪽안쪽먼바다, 제주도남서쪽바깥먼바다")).toBe("남서쪽 먼바다");
    expect(prelimArea("강풍 예비특보 · 12월 19일 오후 : 제주도북부, 제주도산지")).toBe("북부, 산지");
    expect(prelimArea("구역 없는 줄")).toBe("");
    expect(prelimParts("풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 제주도남서쪽안쪽먼바다")).toEqual({ kind: "풍랑 예비특보", when: "19일 새벽", area: "남서쪽 먼바다" });
  });
});
