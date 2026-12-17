import { describe, expect, it } from "vitest";
import { cultureItems, parseCulture } from "@/lib/events/culture";
import { mergeEvents } from "@/lib/events/parse";
import { ApiError } from "@/lib/sea/parse";
import type { JejuEvent } from "@/lib/events/types";

const xml = (items: string) => `<?xml version="1.0"?><response><header><resultCode>00</resultCode></header><body><items>${items}</items></body></response>`;
const item = (o: Record<string, string>) => `<item>${Object.entries(o).map(([k, v]) => `<${k}>${v}</${k}>`).join("")}</item>`;

describe("문화정보(공연·전시) 응답 읽기", () => {
  it("승인 전 키(코드 30)는 notApproved 오류", () => {
    const body = `<OpenAPI_ServiceResponse><cmmMsgHeader><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>`;
    try {
      cultureItems(body);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).notApproved).toBe(true);
    }
  });

  it("기간 안의 제주 공연만, 제주 아닌 지역은 뺌, CDATA·&amp; 풀기", () => {
    const raw = cultureItems(
      xml(
        item({ seq: "1", title: "<![CDATA[제주 겨울 음악회 &amp; 합창]]>", startDate: "20261220", endDate: "20261220", place: "제주아트센터", realmName: "음악", area: "제주" }) +
          item({ seq: "2", title: "서울 전시", startDate: "20261201", endDate: "20270101", area: "서울" }) +
          item({ seq: "3", title: "지난 전시", startDate: "20261001", endDate: "20261130", area: "제주" }) +
          item({ seq: "4", title: "긴 전시", startDate: "20261001", endDate: "20270228", area: "제주", url: "https://example.org/x" }),
      ),
    );
    const out = parseCulture(raw, "2026-12-18", "2027-01-17");
    expect(out.map((e) => e.title)).toEqual(["제주 겨울 음악회 & 합창", "긴 전시"]);
    expect(out[0]).toMatchObject({ id: "culture-1", kind: "음악", addr: "제주아트센터", start: "2026-12-20" });
    expect(out[1].link).toBe("https://example.org/x");
    expect(out[0].link).toMatch(/^https:\/\/search\.naver\.com/);
  });
});

describe("실제 응답 모양(2026-12-19 확인)", () => {
  it("지역이 빈 전국 자료는 제주 흔적이 없으면 뺌, 두 번 감싼 글자 풀기", () => {
    const raw = cultureItems(
      xml(
        item({ seq: "5", title: "체험 프로그램", startDate: "20250417", endDate: "20261231", place: "경기도어린이박물관", area: "" }) +
          item({ seq: "6", title: "뮤직드라마 &amp;lt;불편한 편의점&amp;gt;", startDate: "20261201", endDate: "20261231", place: "제주아트센터", area: "" }) +
          item({ seq: "7", title: "뮤지엄&amp;times;만나다", startDate: "20261201", endDate: "20261231", sigungu: "서귀포시", area: "제주" }),
      ),
    );
    const out = parseCulture(raw, "2026-12-19", "2027-01-17");
    expect(out.map((e) => e.title)).toEqual(["뮤직드라마 <불편한 편의점>", "뮤지엄×만나다"]);
    expect(out[1].addr).toBe("서귀포시");
  });
});

describe("두 출처 합치기", () => {
  const ev = (id: string, title: string, start: string): JejuEvent => ({ id, title, start, end: start, addr: null, tel: null, link: "" });
  it("제목이 같으면(띄어쓰기·괄호 무시) 관광공사 것만 남기고 날짜순", () => {
    const out = mergeEvents([ev("a", "제주 들불축제", "2027-03-10")], [ev("b", "제주들불축제(2027)", "2027-03-10"), ev("c", "겨울 전시", "2026-12-20")]);
    expect(out.map((e) => e.id)).toEqual(["c", "a"]);
  });
});
