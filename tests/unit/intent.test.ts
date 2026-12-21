import { describe, expect, it } from "vitest";
import { needsLiveData } from "@/lib/agent/intent";
import { samplePosts } from "@/lib/community/samples";
import { existsSync } from "node:fs";

describe("AI: 실시간 자료가 필요한 질문인지", () => {
  it.each(["이번주 열리는 제주 행사 있어?", "내일 아침 바람 괜찮아?", "오늘 페트병 버려도 돼?", "이번 주 오일장 언제야", "비 오는 날 갈 만한 실내", "이번 주말에 어디 가면 좋아?", "내일 어디 갈까"])("%s → 도구 사용", (q) => {
    expect(needsLiveData(q)).toBe(true);
  });
  it.each(["고기국수 맛있게 먹는 법", "돌하르방은 뭐야?", "제주어로 안녕하세요는?"])("%s → 일반 답변", (q) => {
    expect(needsLiveData(q)).toBe(false);
  });
});

describe("커뮤니티 예시 글", () => {
  it("사진마다 작가·라이선스·출처가 있고 파일이 실제로 있음", () => {
    expect(samplePosts.length).toBeGreaterThan(0);
    for (const p of samplePosts) {
      expect(p.photos.length).toBeLessThanOrEqual(4);
      for (const ph of p.photos) {
        expect(ph.author && ph.license && ph.source_url).toBeTruthy();
        expect(existsSync(`public${ph.src}`)).toBe(true);
      }
    }
  });
});
