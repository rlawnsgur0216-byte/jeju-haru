import { describe, expect, it } from "vitest";
import { WasteFileSchema, wasteData, wasteForDate, verifyAge, nextDayFor, type WasteFile } from "@/lib/waste";
import { activeBanners, parseDismissed, type BannerNotice } from "@/lib/banner";
import notices from "@/data/notices.json";

describe("6-1 규칙 바뀌는 날", () => {
  const changed: WasteFile = structuredClone(wasteData);
  changed.rules.push({
    ...structuredClone(wasteData.rules[0]),
    id: "new-2027",
    effective_from: "2027-01-01",
    last_verified: "2026-12-30",
    schedule: Object.fromEntries(Object.keys(wasteData.rules[0].schedule).map((k) => [k, "daily" as const])),
  });
  it("연말 자정 경계: 12/31은 옛 규칙, 1/1은 새 규칙", () => {
    expect(wasteForDate("2026-12-31", "jeju-si", changed).rule!.id).toBe("jeju-weekday-current");
    expect(wasteForDate("2027-01-01", "jeju-si", changed).rule!.id).toBe("new-2027");
  });
  it("다음 배출일도 새 규칙을 따른다(비닐은 목·일 → 1/1부터 매일)", () => {
    // 2026-12-28(월)에서 비닐: 옛 규칙의 목요일(12/31)이 먼저, 종이는 1/1(금)에 새 규칙(매일)으로 바로 가능
    expect(nextDayFor("vinyl", "2026-12-28", "jeju-si", changed)).toBe("2026-12-31");
    expect(nextDayFor("paper", "2027-01-01", "jeju-si", changed)).toBe("2027-01-01");
  });
  it("날짜 칸이 틀린 규칙 파일은 받아들이지 않는다(값은 그대로 두고 모양만 검사)", () => {
    const bad = structuredClone(wasteData) as unknown as { rules: { effective_from: string }[] };
    bad.rules[0].effective_from = "2026-02-30";
    expect(WasteFileSchema.safeParse(bad).success).toBe(false);
    expect(WasteFileSchema.safeParse(wasteData).success).toBe(true);
  });
});

describe("6-2 확인일 경과", () => {
  const rule = { last_verified: "2026-12-16" };
  it("14일 미만이면 표시하지 않음, 14일부터 표시", () => {
    expect(verifyAge(rule, "2026-12-29")).toEqual({ days: 13, stale: false });
    expect(verifyAge(rule, "2026-12-30")).toEqual({ days: 14, stale: true });
    expect(verifyAge(rule, "2027-01-15").days).toBe(30);
  });
});

describe("6-3 공지 배너", () => {
  const items: BannerNotice[] = [
    { id: "rule", date: "2027-02-20", title: "배출 규칙이 바뀌어요", body: "…", banner: true, banner_until: "2027-03-31", source_url: "https://www.jeju.go.kr/", last_verified: "2027-02-20", verified: true },
    { id: "plain", date: "2027-02-20", title: "앱 소식", body: "…" },
    { id: "badUntil", date: "2027-02-20", title: "x", body: "…", banner: true, banner_until: "2027-02-30" },
  ];
  it("banner:true만, 시작일·마감일 안에서만", () => {
    expect(activeBanners(items, "2027-02-19", []).map((n) => n.id)).toEqual([]);
    expect(activeBanners(items, "2027-03-01", []).map((n) => n.id)).toEqual(["rule"]);
    expect(activeBanners(items, "2027-04-01", []).map((n) => n.id)).toEqual([]);
  });
  it("닫으면 다시 안 뜸, 깨진 기록은 빈 목록", () => {
    expect(activeBanners(items, "2027-03-01", ["rule"])).toEqual([]);
    for (const raw of [null, "{", "1", "{}"]) expect(parseDismissed(raw)).toEqual([]);
  });
  it("지금 공지 파일에는 배너가 없다(지어낸 공지 없음)", () => {
    expect(activeBanners(notices.items as BannerNotice[], "2026-12-18", [])).toEqual([]);
  });
});
