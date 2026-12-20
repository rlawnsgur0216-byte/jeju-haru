import { describe, expect, it } from "vitest";
import { buildAutoTodo } from "@/lib/autotodo";
import { hideAuto, parseAuto, showAllAuto, toggleAuto } from "@/lib/mytodo";
import type { DayView } from "@/lib/weather/dayView";
import type { Interest } from "@/lib/interests";

const view = (p: Partial<DayView>): DayView => ({ date: "2026-12-21", cond: "clear", tmax: 8, tmin: 3, windMax: 4, pop: 10, source: "short", isToday: true, basis: "rest", wetFrom: null, ...p });

describe("자동 할 일", () => {
  it("특보 > 배출 > 빨래 순서, 배출은 날짜와 시간을 그대로", () => {
    const r = buildAutoTodo({ today: "2026-12-21", warnings: ["강풍주의보", "강풍주의보"], wasteChips: ["플라스틱", "페트병", "캔·병", "스티로폼"], weather: view({}) });
    expect(r.map((x) => [x.kind, x.text, x.note])).toEqual([
      ["안전", "바깥 일정 다시 확인하기", "강풍주의보 발효 중"],
      ["배출", "플라스틱·페트병·캔·병 외 1가지 내놓기", "21일 오후 3시 ~ 22일 오전 4시 · 클린하우스"],
      ["빨래", "빨래 널기", "비 소식 없음 · 바람 4.0m/s"],
    ]);
  });
  it("비 소식·강풍이면 실내 건조", () => {
    expect(buildAutoTodo({ today: "2026-12-21", weather: view({ wetFrom: "15시", pop: 70 }) })[0]).toMatchObject({ text: "빨래는 실내에서 말리기", note: "비 소식 · 15시부터 · 강수확률 70%" });
    expect(buildAutoTodo({ today: "2026-12-21", weather: view({ windMax: 12 }) })[0].note).toBe("바람 12.0m/s로 강해요");
  });
  it("못 받은 자료로는 줄을 만들지 않는다", () => {
    expect(buildAutoTodo({ today: "2026-12-21", weather: null })).toEqual([]);
  });
  it("관심 행사(진행 중)·관심 장(오늘 장날), 근처 장은 관심과 겹치지 않게 1곳", () => {
    const fav: Interest[] = [
      { kind: "event", id: "e", title: "탐라문화제", start: "2026-12-20", end: "2026-12-23", link: "https://example.org", addedAt: "" },
      { kind: "event", id: "later", title: "다음 행사", start: "2026-12-25", end: "2026-12-25", addedAt: "" },
      { kind: "market", id: "jungmun", title: "중문", addedAt: "" },
    ];
    // 중문 3·8일장: 12/18은 장날
    const r = buildAutoTodo({ today: "2026-12-18", interests: fav, nearMarkets: [{ id: "jungmun", name: "중문오일시장", km: "2km" }, { id: "x", name: "다른시장", km: "5km" }] });
    expect(r.map((x) => x.text)).toEqual(["중문오일시장 장 보기", "다른시장 장 구경하기"]);
    const r2 = buildAutoTodo({ today: "2026-12-21", interests: fav });
    expect(r2[0]).toMatchObject({ text: "탐라문화제 가 보기", note: "관심 행사 · 12월 23일까지", href: "https://example.org" });
  });
});

describe("자동 할 일 체크·숨김(오늘 것만 저장)", () => {
  it("체크·숨김·다시 보기, 지난 날 상태는 버림", () => {
    let d = toggleAuto({ "2026-12-20": { done: ["waste"], hidden: [] } }, "2026-12-21", "waste");
    expect(d).toEqual({ "2026-12-21": { done: ["waste"], hidden: [] } });
    d = hideAuto(d, "2026-12-21", "laundry");
    expect(d["2026-12-21"].hidden).toEqual(["laundry"]);
    d = showAllAuto(toggleAuto(d, "2026-12-21", "waste"), "2026-12-21");
    expect(d).toEqual({});
    expect(parseAuto("[1]")).toEqual({});
  });
});
