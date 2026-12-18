import { describe, expect, it } from "vitest";
import { mergeEvents, normTitle } from "@/lib/events/parse";
import { homepageUrl } from "@/lib/events/service";
import { parseCurated } from "@/lib/events/curated";
import type { JejuEvent } from "@/lib/events/types";

const ev = (o: Partial<JejuEvent> & { id: string; title: string; start: string }): JejuEvent => ({ end: o.start, addr: null, tel: null, link: "https://search.naver.com/x", linkType: "search", ...o });

describe("행사 중복 합치기(제목+시작일+장소)", () => {
  it("제목 표기가 달라도(띄어쓰기·특수문자·짧은 괄호) 같은 날·같은 곳이면 하나로", () => {
    expect(normTitle("제주 들불축제 (2027)")).toBe(normTitle("제주들불축제!"));
    const out = mergeEvents([ev({ id: "t", title: "제주 들불축제", start: "2027-03-10", addr: "제주시 애월읍 새별오름" })], [ev({ id: "c", title: "제주들불축제(2027)", start: "2027-03-10", addr: "새별오름 일대", image: "https://img/a.jpg" })]);
    expect(out).toHaveLength(1);
    expect(out[0].image).toBe("https://img/a.jpg"); // 이미지 있는 쪽이 이김
  });
  it("공식 링크가 있는 쪽 링크를 쓰고, 빠진 칸은 다른 쪽에서 채운다", () => {
    const out = mergeEvents(
      [ev({ id: "t", title: "겨울 음악회", start: "2026-12-20", addr: "제주아트센터", image: "https://img/p.jpg" })],
      [ev({ id: "x", title: "겨울음악회", start: "2026-12-20", addr: null, link: "https://official.example/", linkType: "official", tel: "064-000-0000" })],
    );
    expect(out).toHaveLength(1);
    expect(out[0].link).toBe("https://official.example/");
    expect(out[0].linkType).toBe("official");
    expect(out[0].image).toBe("https://img/p.jpg");
    expect(out[0].tel).toBe("064-000-0000");
  });
  it("시작일이나 장소가 다르면 다른 행사", () => {
    const out = mergeEvents([ev({ id: "a", title: "작은 음악회", start: "2026-12-20", addr: "제주아트센터" })], [ev({ id: "b", title: "작은 음악회", start: "2026-12-27", addr: "제주아트센터" }), ev({ id: "c", title: "작은 음악회", start: "2026-12-20", addr: "서귀포예술의전당" })]);
    expect(out.map((e) => e.id).sort()).toEqual(["a", "b", "c"]);
  });
});

describe("관광공사 공식 홈페이지 꺼내기", () => {
  it("a 태그 글에서 첫 주소만, http는 https로", () => {
    expect(homepageUrl('<a href="http://www.buriburi.kr" target="_blank">www.buriburi.kr</a>')).toBe("https://www.buriburi.kr");
    expect(homepageUrl("")).toBeNull();
    expect(homepageUrl(undefined)).toBeNull();
  });
});

describe("직접 정리한 행사 파일", () => {
  const ok = { id: "deulbul-2027", title: "제주들불축제", start: "2027-03-12", end: "2027-03-14", place: "새별오름", kind: "축제", homepage: null, image: null, source_url: "https://www.jeju.go.kr/", verifiedAt: "2026-12-18", verified: false };
  it("기간 안의 항목만, 확인 전이면 verified:false·검색 링크", () => {
    const { events, invalid } = parseCurated([ok], "2027-03-01", "2027-03-31");
    expect(invalid).toBe(0);
    expect(events[0]).toMatchObject({ id: "curated-deulbul-2027", origin: "curated", verified: false, linkType: "search" });
    expect(parseCurated([ok], "2026-12-18", "2027-02-15").events).toHaveLength(0);
  });
  it("출처·확인일이 없거나 날짜가 틀리면 빼고 개수만 센다", () => {
    const { events, invalid } = parseCurated([{ ...ok, source_url: undefined }, { ...ok, verifiedAt: "" }, { ...ok, start: "2027-02-30" }, { ...ok, end: "2027-03-01" }], "2027-01-01", "2027-12-31");
    expect(events).toHaveLength(0);
    expect(invalid).toBe(4);
  });
});

import { homeEvents, isLongRun, soonEvents, weekendEvents, weekendRange } from "@/lib/events/parse";

describe("행사 화면 나누기", () => {
  const today = "2026-12-18"; // 금요일
  const e = (id: string, start: string, end: string): JejuEvent => ev({ id, title: id, start, end });
  const list = [e("long", "2026-06-01", "2027-03-14"), e("endsSoon", "2026-12-01", "2026-12-20"), e("startedWeek", "2026-12-15", "2027-01-20"), e("mid", "2026-11-21", "2027-01-31"), e("sat", "2026-12-19", "2026-12-19"), e("next", "2026-12-27", "2026-12-27")];
  it("6개월 넘는 행사는 상설·장기 전시", () => {
    expect(isLongRun(list[0])).toBe(true);
    expect(isLongRun(list[3])).toBe(false);
  });
  it("오늘 화면: 장기 전시는 따로, 이번 주에 시작·끝나는 행사가 먼저", () => {
    const h = homeEvents(list, today);
    expect(h.long.map((x) => x.id)).toEqual(["long"]);
    expect(h.main.map((x) => x.id)).toEqual(["endsSoon", "startedWeek", "mid"]);
  });
  it("이번 주말(토~일)에 걸치는 행사, 연말 경계와 일요일", () => {
    expect(weekendRange(today)).toEqual({ from: "2026-12-19", to: "2026-12-20" });
    expect(weekendRange("2026-12-27")).toEqual({ from: "2026-12-27", to: "2026-12-27" });
    expect(weekendRange("2026-12-31")).toEqual({ from: "2027-01-02", to: "2027-01-03" });
    expect(weekendEvents(list, today).map((x) => x.id)).toEqual(["long", "mid", "endsSoon", "startedWeek", "sat"]);
  });
  it("곧 시작하는 행사: 내일 이후 시작, 가까운 순", () => {
    expect(soonEvents(list, today, 2).map((x) => x.id)).toEqual(["sat", "next"]);
  });
});
