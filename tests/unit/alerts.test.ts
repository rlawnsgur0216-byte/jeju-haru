import { describe, expect, it } from "vitest";
import { buildAlerts, unseenCount, NOTICES } from "@/lib/alerts";
import type { JejuEvent } from "@/lib/events/types";

const ev = (id: string, start: string, end: string): JejuEvent => ({ id, title: `행사${id}`, start, end, addr: "제주시", tel: null, link: `https://example.org/${id}` });

describe("알림 모으기", () => {
  const today = "2026-12-18";
  it("특보(경보 먼저 온 순서 그대로)·예비특보가 맨 앞, 경보는 빨강", () => {
    const a = buildAlerts({
      today,
      warnings: { issuedAt: null, effectiveAt: null, items: [{ name: "호우경보", kind: "호우", level: "경보", areas: ["제주도북부"] }, { name: "풍랑주의보", kind: "풍랑", level: "주의보", areas: ["제주도앞바다"] }], preliminary: ["풍랑 예비특보 12월 19일 새벽 : 제주도남쪽먼바다"] },
      waste: ["플라스틱"],
      markets: ["함덕오일시장"],
    });
    expect(a.map((x) => x.kind)).toEqual(["특보", "특보", "예비특보", "장날", "배출"]);
    expect(a[0]).toMatchObject({ title: "호우경보 발효 중", tone: "risk" });
    expect(a[1].tone).toBe("warn");
  });
  it("행사는 오늘 시작·내일 시작·오늘까지만", () => {
    const a = buildAlerts({ today, events: [ev("1", today, "2026-12-20"), ev("2", "2026-12-19", "2026-12-19"), ev("3", "2026-12-01", today), ev("4", "2026-12-01", "2026-12-30"), ev("5", "2026-12-25", "2026-12-25")] });
    expect(a.map((x) => x.title)).toEqual(["오늘 시작 · 행사1", "내일 시작 · 행사2", "오늘까지 · 행사3"]);
  });
  it("월말·연말에도 내일을 맞게 계산", () => {
    const a = buildAlerts({ today: "2026-12-31", events: [ev("9", "2027-01-01", "2027-01-01")] });
    expect(a[0].title).toBe("내일 시작 · 행사9");
  });
  it("장이 여러 곳이면 '외 n곳'", () => {
    const [m] = buildAlerts({ today, markets: ["한림민속오일시장", "고성오일시장"] });
    expect(m.title).toBe("오늘 장날 · 한림민속오일시장 외 1곳");
  });
  it("읽은 것은 개수에서 뺀다(공지 포함)", () => {
    // 배출·장날·공지만 있으면(처음 온 사람) 벨 숫자는 0
    const daily = buildAlerts({ today, waste: ["종이"], markets: ["중문오일시장"] });
    expect(unseenCount(daily, new Set())).toBe(0);
    expect(NOTICES.length).toBeGreaterThan(0);
    // 특보·예비특보만 센다. 읽으면 빠진다
    const a = buildAlerts({ today, waste: ["종이"], warnings: { issuedAt: null, effectiveAt: null, items: [{ name: "강풍주의보", kind: "강풍", level: "주의보", areas: ["제주도북부"] }], preliminary: ["풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 제주도앞바다"] } });
    expect(unseenCount(a, new Set())).toBe(2);
    expect(unseenCount(a, new Set([a[0].id]))).toBe(1);
  });
});
