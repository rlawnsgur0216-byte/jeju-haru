import { describe, expect, it } from "vitest";
import { extractTags, insertTag, matchesQuery, relatedTerms, splitBody, typingTag } from "@/lib/community/hashtags";

describe("해시태그", () => {
  it("본문에서 태그 읽기(한 번씩, 문장부호 앞에서 끊김)", () => {
    expect(extractTags("오름 다녀왔어요 #오름, #새별오름 #오름!")).toEqual(["오름", "새별오름"]);
    expect(extractTags("태그 없음 # 띄어쓴 샵")).toEqual([]);
  });
  it("화면용 조각 나누기", () => {
    expect(splitBody("좋아요 #바다 최고")).toEqual([{ text: "좋아요 " }, { text: "#바다", tag: "바다" }, { text: " 최고" }]);
  });
  it("쓰고 있던 태그를 고른 태그로 바꾸기, 없으면 끝에 붙이기", () => {
    expect(typingTag("산책 #오", 5)).toBe("오");
    expect(insertTag("산책 #오", 5, "오름")).toEqual({ body: "산책 #오름 ", cursor: 7 });
    expect(insertTag("산책 좋아요", 6, "산책").body).toBe("산책 좋아요 #산책 ");
    expect(insertTag("#산책 ", 4, "산책").body).toBe("#산책 ");
  });
});

describe("커뮤니티 검색", () => {
  const posts = [
    { body: "아침 산책 #오름 #새별오름", tag_name: "새별오름" },
    { body: "장 보고 밥까지 #오일장", tag_name: "제주민속오일시장" },
    { body: "비 오는 날 #카페 #오름", tag_name: null },
  ];
  it("본문·태그·장소 이름으로 찾기(# 붙여도, 띄어 써도)", () => {
    expect(posts.filter((p) => matchesQuery(p, "#오름")).length).toBe(2);
    expect(posts.filter((p) => matchesQuery(p, "민속 오일")).length).toBe(1);
    expect(posts.filter((p) => matchesQuery(p, "")).length).toBe(3);
  });
  it("관련 검색어: 검색어가 들어간 태그·이름을 많이 쓰인 순으로, 같은 낱말은 빼고", () => {
    const r = relatedTerms(posts, "오름").map((x) => x.term);
    expect(r[0]).toBe("새별오름");
    expect(r).not.toContain("오름");
    expect(relatedTerms(posts, "오일").map((x) => x.term)).toEqual(expect.arrayContaining(["오일장", "제주민속오일시장"]));
  });
  it("검색어가 없으면 인기 태그", () => {
    expect(relatedTerms(posts, "", 1)[0]).toMatchObject({ term: "오름", count: 2, isTag: true });
  });
});
