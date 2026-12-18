import { describe, expect, it } from "vitest";
import { CHECKLIST, parseChecklist, parseDone, toggleDone } from "@/lib/checklist";

describe("입주 첫 주 체크리스트", () => {
  it("지금 파일은 예시 2개뿐이고 '예시' 표시", () => {
    expect(CHECKLIST).toHaveLength(2);
    expect(CHECKLIST.every((i) => i.example)).toBe(true);
  });
  it("출처 주소·확인일이 없거나 틀리면 체크할 수 없다", () => {
    const list = parseChecklist({
      items: [
        { id: "a", title: "A", sourceUrl: "https://www.jeju.go.kr/", verifiedAt: "2026-12-16" },
        { id: "b", title: "B", sourceUrl: "", verifiedAt: "2026-12-16" },
        { id: "c", title: "C", sourceUrl: "https://x.kr/", verifiedAt: "" },
        { id: "d", title: "D", sourceUrl: "http://x.kr/", verifiedAt: "2026-12-16" },
        { id: "e", title: "E", sourceUrl: "https://x.kr/", verifiedAt: "2026-02-30" },
        { id: "f", title: "F", sourceUrl: "javascript:alert(1)", verifiedAt: "2026-12-16", link: "https://evil.example" },
        { id: "", title: "이름 없음" },
        { id: "a", title: "겹친 id" },
      ],
    });
    expect(list.map((i) => [i.id, i.checkable])).toEqual([["a", true], ["b", false], ["c", false], ["d", false], ["e", false], ["f", false]]);
    expect(list.find((i) => i.id === "f")!.link).toBeNull();
  });
  it("체크할 수 없는 항목은 눌러도 그대로, 깨진 저장값은 빈 목록", () => {
    const [ok, no] = parseChecklist({ items: [{ id: "a", title: "A", sourceUrl: "https://x.kr/", verifiedAt: "2026-12-16" }, { id: "b", title: "B" }] });
    expect(toggleDone([], ok)).toEqual(["a"]);
    expect(toggleDone(["a"], ok)).toEqual([]);
    expect(toggleDone([], no)).toEqual([]);
    for (const raw of [null, "{", "{}", "123", "[1,2]"]) expect(parseDone(raw)).toEqual([]);
    expect(parseDone('["a",3,"b"]')).toEqual(["a", "b"]);
  });
});
