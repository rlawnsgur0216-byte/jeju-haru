import { describe, expect, it } from "vitest";
import { friendlyError, placeSearchUrl, safeNext, timeAgo, validatePost, type PostInput } from "@/lib/community/posts";

const ok: PostInput = { body: "아침 일찍 가니 한산했어요", tag_type: "market", tag_ref: "jeju-minsok", tag_name: "제주민속오일시장", visited_on: "2026-12-12", visibility: "public", photos: [] };

describe("기록 글 검사", () => {
  it("정상 글은 통과", () => {
    expect(validatePost(ok, "2026-12-18")).toBeNull();
    expect(validatePost({ ...ok, tag_type: "place", tag_ref: null, tag_name: "협재 해변" }, "2026-12-18")).toBeNull();
  });
  it("길이: 2자 미만·1000자 초과는 막음(앞뒤 공백 제외)", () => {
    expect(validatePost({ ...ok, body: "  좋 " })).toMatch(/2자 이상/);
    expect(validatePost({ ...ok, body: "가".repeat(1000) })).toBeNull();
    expect(validatePost({ ...ok, body: "가".repeat(1001) })).toMatch(/1000자/);
  });
  it("일상 글은 장소 없이 되고, 사진은 4장까지", () => {
    expect(validatePost({ ...ok, tag_type: "free", tag_ref: null, tag_name: null })).toBeNull();
    expect(validatePost({ ...ok, photos: ["a", "b", "c", "d"] })).toBeNull();
    expect(validatePost({ ...ok, photos: ["a", "b", "c", "d", "e"] })).toMatch(/4장/);
    expect(validatePost({ ...ok, visibility: "private" })).toBeNull();
  });
  it("행사·오일장은 목록에서 골라야 하고, 장소는 이름이 있어야 함", () => {
    expect(validatePost({ ...ok, tag_ref: null })).toMatch(/골라/);
    expect(validatePost({ ...ok, tag_type: "place", tag_ref: null, tag_name: "  " })).toMatch(/어디에/);
    expect(validatePost({ ...ok, tag_type: "place", tag_ref: null, tag_name: "가".repeat(41) })).toMatch(/40자/);
  });
  it("욕설(띄어 써도)과 전화번호는 막음", () => {
    expect(validatePost({ ...ok, body: "여기 시 발 별로" })).toMatch(/불쾌/);
    expect(validatePost({ ...ok, body: "문의 010-1234-5678 주세요" })).toMatch(/전화번호/);
    expect(validatePost({ ...ok, body: "문의 01012345678" })).toMatch(/전화번호/);
  });
  it("다녀온 날은 오늘까지(월말·연말 경계 포함)", () => {
    expect(validatePost({ ...ok, visited_on: "2026-12-31" }, "2026-12-31")).toBeNull();
    expect(validatePost({ ...ok, visited_on: "2027-01-01" }, "2026-12-31")).toMatch(/오늘이나/);
    expect(validatePost({ ...ok, visited_on: null }, "2026-12-31")).toBeNull();
  });
});

describe("오류 문구", () => {
  it("DB 규칙 오류를 쉬운 말로", () => {
    expect(friendlyError({ message: "RATE_LIMIT" })).toMatch(/20개/);
    expect(friendlyError({ message: "DUPLICATE" })).toMatch(/이미 올렸/);
    expect(friendlyError({ code: "23505", message: "duplicate key" })).toMatch(/이미 신고/);
    expect(friendlyError({ code: "42501", message: "permission denied" })).toMatch(/로그인/);
    expect(friendlyError({ message: "TypeError: Failed to fetch" })).toMatch(/연결하지 못했/);
    expect(friendlyError(null, true)).toMatch(/오프라인/);
  });
});

describe("로그인 뒤 돌아갈 주소", () => {
  it("우리 사이트 안 경로만", () => {
    expect(safeNext("/community")).toBe("/community");
    expect(safeNext("/me")).toBe("/me");
    expect(safeNext("https://evil.example")).toBe("/me");
    expect(safeNext("//evil.example")).toBe("/me");
    expect(safeNext("/\\evil.example")).toBe("/me");
    expect(safeNext(null)).toBe("/me");
  });
});

describe("보조", () => {
  it("장소 이름으로 카카오맵 검색 주소(좌표 없음)", () => {
    expect(placeSearchUrl("협재 해변")).toBe("https://map.kakao.com/?q=%EC%A0%9C%EC%A3%BC%20%ED%98%91%EC%9E%AC%20%ED%95%B4%EB%B3%80");
  });
  it("쓴 시각: 방금·분·시간·어제·날짜(한국 시각, 자정 경계)", () => {
    const now = new Date("2026-12-18T10:00:00+09:00");
    expect(timeAgo("2026-12-18T09:59:30+09:00", now)).toBe("방금");
    expect(timeAgo("2026-12-18T09:15:00+09:00", now)).toBe("45분 전");
    expect(timeAgo("2026-12-18T00:00:00+09:00", now)).toBe("10시간 전");
    expect(timeAgo("2026-12-17T09:00:00+09:00", now)).toBe("어제");
    expect(timeAgo("2026-12-15T23:30:00+09:00", now)).toBe("12월 15일");
    expect(timeAgo("2026-11-30T23:59:00+09:00", now)).toBe("11월 30일");
  });
});
