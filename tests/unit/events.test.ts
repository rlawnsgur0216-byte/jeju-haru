import { describe, it, expect, beforeAll } from "vitest";
import { eventBadge, eventItems, ongoingEvents, parseEvents, upcomingEvents, weekOpenEvents } from "@/lib/events/parse";
import { getEvents } from "@/lib/events/service";

const LINK = "https://korean.visitkorea.or.kr/search/search_list.do?keyword=";
const ok = (item: unknown) => ({ response: { header: { resultCode: "0000", resultMsg: "OK" }, body: { items: { item }, totalCount: 1 } } });

describe("행사 응답 정리", () => {
  it("성공 응답에서 목록을 꺼낸다(한 건이면 객체로 와도)", () => {
    expect(eventItems(ok({ title: "a" }))).toHaveLength(1);
    expect(eventItems(ok([{ title: "a" }, { title: "b" }]))).toHaveLength(2);
    expect(eventItems({ response: { header: { resultCode: "0000" }, body: { items: "" } } })).toEqual([]);
  });
  it("승인 전 키(코드 30)는 데모로 넘길 수 있게 표시", () => {
    let err: any = null;
    try {
      eventItems({ OpenAPI_ServiceResponse: { cmmMsgHeader: { returnReasonCode: "30", errMsg: "SERVICE ERROR" } } });
    } catch (e) {
      err = e;
    }
    expect(err?.notApproved).toBe(true);
  });
  it("2주 안에 하루라도 열리는 행사만, 시작일 순, 같은 행사는 한 번", () => {
    const raw = [
      { contentid: "1", title: "긴 전시", eventstartdate: "20261101", eventenddate: "20270131", addr1: "제주시 ○○로 1" },
      { contentid: "2", title: "지난 행사", eventstartdate: "20261201", eventenddate: "20261210" },
      { contentid: "3", title: "먼 행사", eventstartdate: "20270301", eventenddate: "20270302" },
      { contentId: "4", title: "낙타표기 행사", eventStartDate: "20261220", eventEndDate: "20261221" },
      { contentid: "1", title: "긴 전시", eventstartdate: "20261101", eventenddate: "20270131" },
    ];
    const list = parseEvents(raw, "2026-12-17", "2026-12-30", LINK);
    expect(list.map((e) => e.title)).toEqual(["긴 전시", "낙타표기 행사"]);
    expect(list[0].addr).toBe("제주시 ○○로 1");
    expect(list[0].link).toBe(LINK + encodeURIComponent("긴 전시"));
  });
  it("제목의 태그는 지운다", () => {
    const [e] = parseEvents([{ contentid: "9", title: "<b>탐라</b> 축제", eventstartdate: "20261217" }], "2026-12-17", "2026-12-30", LINK);
    expect(e.title).toBe("탐라 축제");
    expect(e.end).toBe("2026-12-17");
  });
});

describe("행사 날짜 배지", () => {
  const t = "2026-12-17";
  it("진행 중·오늘까지·오늘 시작", () => {
    expect(eventBadge({ start: "2026-12-10", end: "2026-12-20" }, t).label).toBe("진행 중");
    expect(eventBadge({ start: "2026-12-10", end: t }, t).label).toBe("오늘까지");
    expect(eventBadge({ start: t, end: "2026-12-20" }, t).label).toBe("오늘 시작");
  });
  it("앞으로 열리면 D-N(월말·연말 넘어가도)", () => {
    expect(eventBadge({ start: "2026-12-20", end: "2026-12-20" }, t).label).toBe("D-3");
    expect(eventBadge({ start: "2027-01-02", end: "2027-01-03" }, "2026-12-31").label).toBe("D-2");
  });
});

describe("키가 없으면 데모", () => {
  beforeAll(() => {
    delete process.env.DATA_GO_KR_SERVICE_KEY;
  });
  it("데모 행사는 이름에 실제가 아니라고 밝힌다", async () => {
    const d = await getEvents(new Date("2026-12-17T09:00:00+09:00"));
    expect(d.mode).toBe("demo");
    expect(d.verified).toBe(false);
    expect(d.from).toBe("2026-12-17");
    expect(d.to).toBe("2027-02-14"); // 앞으로 60일(연말 넘김)
    expect(d.events.length > 0).toBe(true);
    expect(d.events.every((e) => e.title.includes("실제 행사 아님"))).toBe(true);
  });
});

describe("오늘 진행 중 / 다가오는 행사 나누기", () => {
  const t = "2026-12-31";
  const list = [
    { title: "길게", start: "2026-12-01", end: "2027-01-10" },
    { title: "오늘까지", start: "2026-12-20", end: t },
    { title: "오늘 시작", start: t, end: "2027-01-02" },
    { title: "어제 끝", start: "2026-12-25", end: "2026-12-30" },
    { title: "새해", start: "2027-01-01", end: "2027-01-01" },
  ];
  it("오늘 열리는 것만, 곧 끝나는 순서로(연말 경계)", () => {
    expect(ongoingEvents(list, t).map((e) => e.title)).toEqual(["오늘까지", "오늘 시작", "길게"]);
  });
  it("내일 이후 시작하는 것만(오늘 시작은 오늘 화면에만)", () => {
    expect(upcomingEvents(list, t).map((e) => e.title)).toEqual(["새해"]);
  });
  it("두 목록이 겹치지 않음", () => {
    const now = ongoingEvents(list, t);
    expect(upcomingEvents(list, t).some((e) => now.includes(e))).toBe(false);
  });
});

describe("주간 카드: 이번 주(오늘~6일 뒤)에 열리는 행사(행사 탭과 같은 묶음)", () => {
  const mk = (title: string, start: string, end = start) => ({ id: title, title, start, end, addr: null, tel: null, link: "" });
  it("진행 중·오늘·이번 주 시작은 넣고, 어제 끝남·7일째 시작은 빼고, 곧 끝나는 순(연말 경계)", () => {
    const list = [mk("어제 끝", "2026-12-20", "2026-12-27"), mk("진행", "2026-12-20", "2027-01-02"), mk("오늘", "2026-12-28"), mk("내일", "2026-12-29"), mk("엿새 뒤", "2027-01-03"), mk("이레 뒤", "2027-01-04"), mk("장기", "2026-06-01", "2027-06-01")];
    const w = weekOpenEvents(list, "2026-12-28");
    expect(w.main.map((e) => e.title)).toEqual(["오늘", "내일", "진행", "엿새 뒤"]);
    expect(w.long.map((e) => e.title)).toEqual(["장기"]);
  });
});
