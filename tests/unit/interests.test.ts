import { describe, expect, it } from "vitest";
import { interestAlerts, parseInterests, toggleInterest, type Interest } from "@/lib/interests";
import { buildAlerts } from "@/lib/alerts";

const ev = (id: string, start: string, end: string): Interest => ({ kind: "event", id, title: `행사${id}`, start, end, addedAt: "" });
const mk = (id: string): Interest => ({ kind: "market", id, title: id, addedAt: "" });

describe("관심 등록", () => {
  it("누르면 등록, 다시 누르면 해제, 지난 행사는 정리", () => {
    let l = toggleInterest([], ev("a", "2026-12-20", "2026-12-20"), "2026-12-18");
    expect(l.length).toBe(1);
    l = toggleInterest(l, mk("jungmun"), "2026-12-18");
    expect(toggleInterest(l, mk("jungmun"), "2026-12-18").map((x) => x.id)).toEqual(["a"]);
    expect(toggleInterest([ev("old", "2026-12-01", "2026-12-02")], mk("hallim"), "2026-12-18").map((x) => x.id)).toEqual(["hallim"]);
  });
  it("저장된 값이 깨져 있으면 빈 목록", () => {
    expect(parseInterests("{bad")).toEqual([]);
    expect(parseInterests(JSON.stringify([{ kind: "event", id: "x" }, mk("hallim")])).length).toBe(1);
  });
});

describe("관심 알림", () => {
  it("행사: 하루 전에 '내일 시작', 당일은 '오늘 시작', 이틀 뒤부터는 아직", () => {
    const l = [ev("d3", "2026-12-21", "2026-12-25"), ev("d1", "2026-12-19", "2026-12-19"), ev("d0", "2026-12-18", "2026-12-30"), ev("d4", "2026-12-22", "2026-12-22")];
    const r = interestAlerts(l, "2026-12-18");
    expect(r.map((x) => x.title)).toEqual(["관심 행사 오늘 시작 · 행사d0", "관심 행사 내일 시작 · 행사d1"]);
  });
  it("진행 중인 행사는 마지막 날에 '오늘까지'", () => {
    expect(interestAlerts([ev("e", "2026-12-10", "2026-12-18")], "2026-12-18")[0].title).toBe("관심 행사 오늘까지 · 행사e");
    expect(interestAlerts([ev("e", "2026-12-10", "2026-12-20")], "2026-12-18")).toEqual([]);
  });
  it("오일장: 다음 장날이 내일이나 오늘이면(월말·연말 넘어도)", () => {
    // 중문 3·8일장: 12/18 당일, 1/2 → 다음 장 1/3(내일), 12/31 → 1/3은 사흘 뒤라 아직
    expect(interestAlerts([mk("jungmun")], "2026-12-18")[0]).toMatchObject({ title: "관심 오일장 오늘 장날 · 중문오일시장", daysLeft: 0, href: "/market/jungmun" });
    expect(interestAlerts([mk("jungmun")], "2027-01-02")[0]).toMatchObject({ title: "관심 오일장 내일 장날 · 중문오일시장", body: "1월 3일 장날" });
    expect(interestAlerts([mk("jungmun")], "2026-12-31")).toEqual([]);
    expect(interestAlerts([mk("jungmun")], "2026-12-19")).toEqual([]);
  });
  it("벨 알림에서는 특보 다음, 일반 행사보다 먼저", () => {
    const a = buildAlerts({ today: "2026-12-18", interests: [mk("jungmun")], markets: ["중문오일시장"] });
    expect(a.map((x) => x.kind)).toEqual(["관심", "장날"]);
  });
});
