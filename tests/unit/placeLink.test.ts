import { describe, it, expect } from "vitest";
import { addrQueries, pickPlace, placeHref } from "@/lib/placeLink";

describe("앱 안 장소 지도 주소", () => {
  it("이름·주소·동네만 넣는다", () => {
    expect(placeHref("이호테우해수욕장", { near: "nohyeong" })).toBe("/place?q=%EC%9D%B4%ED%98%B8%ED%85%8C%EC%9A%B0%ED%95%B4%EC%88%98%EC%9A%95%EC%9E%A5&near=nohyeong");
    expect(new URLSearchParams(placeHref("A", { addr: " 제주시 B " }).split("?")[1]).get("addr")).toBe("제주시 B");
  });
  it("이름이 같은 곳 먼저, 주차장은 뒤로", () => {
    const list = [{ place_name: "용담해안도로 주차장" }, { place_name: "용담해안도로" }, { place_name: "용담해안도로 카페" }];
    expect(pickPlace("용담해안도로", list)?.place_name).toBe("용담해안도로");
    expect(pickPlace("용담 해안도로", list.slice(0, 1).concat({ place_name: "카페 용담" }))?.place_name).toBe("카페 용담");
    expect(pickPlace("x", [])).toBeNull();
  });
  it("행사 주소 검색어 후보", () => {
    expect(addrQueries("제주시 제주4.3평화공원 제주4.3평화기념관")).toEqual(["제주시 제주4.3평화공원 제주4.3평화기념관", "제주4.3평화공원 제주4.3평화기념관", "제주4.3평화기념관"]);
  });
});
