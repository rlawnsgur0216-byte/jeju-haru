import { describe, expect, it } from "vitest";
import { enrichEvents, matchPlace, sameEvent, slim, titleSegments, vjDetailUrl, type VjItem } from "@/lib/photos/visitjeju";
import type { JejuEvent } from "@/lib/events/types";

const item = (id: string, title: string, thumb: string | null = `https://img/${id}.webp`): VjItem => ({ id, title, image: thumb, thumb });

describe("비짓제주: 같은 행사 알아보기", () => {
  it("순서가 바뀐 제목, [지역] 머리말, 괄호 한자는 같은 행사", () => {
    expect(sameEvent("찰나의 영원, 제주를 담다 - 고 김영갑 작가 기증 사진전", "고 김영갑 작가 기증 사진전 <찰나의 영원, 제주를 담다>")).toBe(true);
    expect(sameEvent("[제주 서귀포] 유니티 심포니 오케스트라 창단연주회", "[(주)도레미컴퍼니] 유니티 심포니 오케스트라 창단연주회")).toBe(true);
    expect(sameEvent("김순이 기증 작품 특별전《시인의 화실》", "김순이 기증 작품 특별전 「시인(詩人)의 화실(畫室)」")).toBe(true);
  });
  it("장소 이름(짧은 덩어리)만 겹치는 다른 행사는 아님", () => {
    expect(sameEvent("2026 산지천갤러리 《SJC 아카이브 윈도우: 붉은 방》 상설전시", "산지천갤러리 「포토진 워크숍: 우리가 바라본 원도심」")).toBe(false);
    // 같은 시리즈의 다른 회차
    expect(sameEvent("2026 산지천갤러리 《SJC 아카이브 윈도우: 붉은 방》 상설전시", "산지천갤러리 윈도우갤러리 상설전시 《SJC 아카이브 윈도우: 푸른 날》")).toBe(false);
  });
  it("앞 연도만 다른 같은 제목은 같은 행사로 봄(날짜는 우리 자료 기준이라 안전)", () => {
    expect(titleSegments("2026 제주 들불축제")).toEqual(titleSegments("제주 들불축제"));
  });
});

describe("비짓제주: 행사에 공식 안내·사진 붙이기", () => {
  const ev = (o: Partial<JejuEvent>): JejuEvent => ({ id: "a", title: "유니티 심포니 오케스트라 창단연주회", start: "2026-12-20", end: "2026-12-20", addr: null, tel: null, link: "https://search", linkType: "search", ...o });
  it("검색 링크는 비짓제주 상세로, 사진이 없을 때만 비짓제주 사진", () => {
    const { events, matched } = enrichEvents([ev({}), ev({ id: "b", image: "https://tour/x.jpg", imageCredit: "한국관광공사" }), ev({ id: "c", title: "전혀 다른 행사 제목입니다" })], [item("CNTS_1", "[(주)도레미] 유니티 심포니 오케스트라 창단연주회")]);
    expect(matched).toBe(2);
    expect(events[0]).toMatchObject({ link: vjDetailUrl("CNTS_1"), linkType: "official", image: "https://img/CNTS_1.webp", imageCredit: "비짓제주" });
    expect(events[1]).toMatchObject({ link: vjDetailUrl("CNTS_1"), image: "https://tour/x.jpg", imageCredit: "한국관광공사" });
    expect(events[2].link).toBe("https://search");
  });
  it("후보가 둘 이상이면(전시와 연계 체험) 붙이지 않음", () => {
    const { matched } = enrichEvents([ev({ title: "기획전시 《김만덕, 기록이 되다》" })], [item("A", "2026 김만덕기념관 기획전 <김만덕, 기록이 되다 - 김만덕을 기록한 사람들>"), item("B", "나만의 실록 만들기 - 《김만덕, 기록이 되다》 연계 체험")]);
    expect(matched).toBe(0);
  });
  it("이미 공식 주소가 있으면 주소는 그대로", () => {
    const { events } = enrichEvents([ev({ link: "https://official", linkType: "official" })], [item("CNTS_1", "유니티 심포니 오케스트라 창단연주회")]);
    expect(events[0].link).toBe("https://official");
  });
});

describe("비짓제주: 장소 사진", () => {
  const items = [item("1", "붉은오름(성산읍)"), item("2", "서우봉둘레길"), item("3", "사진없는오름", null), item("4", "카페거리")];
  it("이름이 같은 곳(괄호 무시) → 우리 이름으로 시작하는 곳, 사진 있는 것만", () => {
    expect(matchPlace(items, "붉은오름")?.id).toBe("1");
    expect(matchPlace(items, "서우봉")?.id).toBe("2");
    expect(matchPlace(items, "사진없는오름")).toBeNull();
    expect(matchPlace(items, "카페")).toBeNull(); // 두 글자는 같은 이름일 때만
  });
  it("응답 항목 줄이기: http 사진은 https로, 제목·id 없으면 버림", () => {
    expect(slim({ contentsid: "C1", title: " 매오름 ", repPhoto: { photoid: { imgpath: "http://a/b.webp", thumbnailpath: null } } })).toEqual({ id: "C1", title: "매오름", image: "https://a/b.webp", thumb: "https://a/b.webp" });
    expect(slim({ title: "x" })).toBeNull();
  });
});
