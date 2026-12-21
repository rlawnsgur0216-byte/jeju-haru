import { describe, it, expect } from "vitest";
import { kopisItems, parseKopis } from "@/lib/events/kopis";
import { ApiError } from "@/lib/sea/parse";

// 2026-12-21 KOPIS 'API 항목확인' 응답 예시와 같은 모양(제주 항목은 시험용)
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<dbs>
  <db>
    <mt20id>PF000001</mt20id>
    <prfnm>제주 시험 뮤지컬 &amp; 노래</prfnm>
    <prfpdfrom>2026.12.10</prfpdfrom>
    <prfpdto>2026.12.25</prfpdto>
    <fcltynm>제주아트센터</fcltynm>
    <poster>http://www.kopis.or.kr/upload/pfmPoster/PF_PF000001.jpg</poster>
    <area>제주특별자치도</area>
    <genrenm>뮤지컬</genrenm>
    <openrun>N</openrun>
    <prfstate>공연중</prfstate>
  </db>
  <db>
    <mt20id>PF178134</mt20id>
    <prfnm>반짝반짝 인어공주</prfnm>
    <prfpdfrom>2021.08.21</prfpdfrom>
    <prfpdto>2027.09.29</prfpdto>
    <fcltynm>달밤엔씨어터</fcltynm>
    <area>서울특별시</area>
    <genrenm>뮤지컬</genrenm>
  </db>
  <db>
    <mt20id>PF000002</mt20id>
    <prfnm>지난 공연</prfnm>
    <prfpdfrom>2026.11.01</prfpdfrom>
    <prfpdto>2026.11.30</prfpdto>
    <fcltynm>서귀포예술의전당</fcltynm>
    <area>제주특별자치도</area>
    <genrenm>연극</genrenm>
  </db>
</dbs>`;

describe("KOPIS 공연", () => {
  it("제목 끝 지역 꼬리표는 뺀다", async () => {
    const { dropRegionTag } = await import("@/lib/events/kopis");
    expect(dropRegionTag("난타 [제주]")).toBe("난타");
    expect(dropRegionTag("어린이 서커스 쇼 [제주 서귀포]")).toBe("어린이 서커스 쇼");
    expect(dropRegionTag("[제주] 앞 꼬리표는 그대로")).toBe("[제주] 앞 꼬리표는 그대로");
  });
  it("XML을 읽고 제주·기간 안 공연만, 날짜·링크·사진을 맞춘다", () => {
    const list = parseKopis(kopisItems(XML), "2026-12-21", "2027-02-18");
    expect(list).toHaveLength(1);
    const e = list[0];
    expect(e.title).toBe("제주 시험 뮤지컬 & 노래");
    expect(e.start).toBe("2026-12-10");
    expect(e.end).toBe("2026-12-25");
    expect(e.kind).toBe("뮤지컬");
    expect(e.addr).toBe("제주 제주아트센터");
    expect(e.origin).toBe("kopis");
    expect(e.linkType).toBe("official");
    expect(e.link).toContain("mt20Id=PF000001");
    expect(e.image?.startsWith("https://")).toBe(true);
  });
  it("결과 없음(04)은 빈 목록, 키 오류(02)는 승인 대기로", () => {
    expect(kopisItems("<dbs></dbs>")).toEqual([]);
    expect(kopisItems("<dbs><returncode>04</returncode></dbs>")).toEqual([]);
    try {
      kopisItems("<dbs><returncode>02</returncode><errmsg>SERVICE KEY IS NOT REGISTERED ERROR</errmsg></dbs>");
      throw new Error("no throw");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).notApproved).toBe(true);
    }
  });
});
