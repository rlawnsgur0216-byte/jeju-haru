import { describe, expect, it } from "vitest";
import { buildTodo, MAX_TODO } from "@/lib/todo";
import type { DayView } from "@/lib/weather/dayView";

const today = "2026-12-18";
const view = (o: Partial<DayView> = {}) => ({ date: today, cond: "cloudy", tmax: 11, tmin: 7, windMax: 4.6, pop: 20, source: "short", isToday: true, basis: "rest", wetFrom: null, ...o }) as DayView;
const noWarn = { issuedAt: null, effectiveAt: null, items: [], preliminary: [] };

describe("오늘 할 일", () => {
  it("안전 > 배출 > 날씨 > 장날 > 행사, 최대 4줄", () => {
    const lines = buildTodo({
      today,
      warnings: { ...noWarn, preliminary: ["풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 남서쪽먼바다", "풍랑 예비특보 · 12월 19일 오전(06시~12시) : 서부앞바다"] },
      waste: { status: "before-open", chips: ["플라스틱", "페트병", "스티로폼", "캔·병"] },
      weather: { view: view() },
      markets: ["중문오일시장"],
      events: [{ title: "송년음악회", start: today, end: today }],
    });
    expect(lines.length).toBe(MAX_TODO);
    expect(lines.map((l) => l.kind)).toEqual(["예비특보", "배출", "날씨", "장날"]);
    expect(lines[0].text).toBe("내일 새벽·오전 풍랑 예비특보");
    expect(lines[1].text).toBe("오늘 오후 3시부터 플라스틱·페트병·스티로폼 배출");
    expect(lines[2].text).toBe("오늘 바람 4.6m/s, 비 소식 없음: 빨래 널기 괜찮아요");
    expect(lines[3].text).toBe("중문오일시장이 열려요");
  });
  it("발효 중 특보가 맨 앞, 비·센바람이면 실내 건조", () => {
    const lines = buildTodo({ today, warnings: { ...noWarn, items: [{ name: "강풍주의보", kind: "강풍", level: "주의보", areas: ["제주도"] }] }, weather: { view: view({ windMax: 12 }) } });
    expect(lines[0]).toMatchObject({ kind: "특보", tone: "warn", text: "강풍주의보 발효 중 · 야외 일정 조심하세요" });
    expect(lines[1].text).toBe("오늘 바람 12.0m/s로 강해요: 빨래는 실내 건조 추천");
    expect(buildTodo({ today, weather: { view: view({ pop: 70 }) } })[0].text).toBe("오늘 비 소식 · 바람 4.6m/s: 빨래는 실내 건조 추천");
  });
  it("못 받은 자료는 '확인 못 했어요', 오래된 날씨는 마지막 확인 시각", () => {
    const lines = buildTodo({ today, warnings: null, waste: null, weather: null });
    expect(lines.map((l) => l.text)).toEqual(["특보를 확인 못 했어요 · 기상청 안내를 확인하세요", "오늘 배출 규칙을 확인 못 했어요 · 확인 필요", "오늘 날씨를 확인 못 했어요"]);
    expect(buildTodo({ today, weather: { view: view(), staleAt: "9:30" } })[0].text).toMatch(/\(마지막 확인 9:30\)$/);
  });
  it("불러오는 중(undefined)이면 줄을 만들지 않고, 행사는 오늘 시작·오늘까지만", () => {
    expect(buildTodo({ today })).toEqual([]);
    const ev = buildTodo({ today, events: [{ title: "A", start: today, end: "2026-12-20" }, { title: "B", start: "2026-12-01", end: today }, { title: "C", start: "2026-12-01", end: "2026-12-30" }] });
    expect(ev.map((l) => l.text)).toEqual(["오늘 시작 · A", "오늘까지 · B"]);
  });
});

describe("예비특보 한 줄 요약", () => {
  it("같은 날·종류는 묶고 시간대별 구역을 붙인다", async () => {
    const { prelimSummary } = await import("../../lib/todo");
    const lines = [
      "풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 제주도남서쪽안쪽먼바다, 제주도남서쪽바깥먼바다",
      "풍랑 예비특보 · 12월 19일 오전(09시~12시) : 제주도앞바다(제주도서부앞바다)",
    ];
    expect(prelimSummary(lines, "2026-12-18" as never)).toEqual(["내일 풍랑 예비특보 · 새벽 남서쪽 먼바다, 오전 서부 앞바다"]);
    expect(prelimSummary([], "2026-12-18" as never)).toEqual([]);
  });
});
