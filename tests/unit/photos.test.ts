import { describe, expect, it } from "vitest";
import { nameVariants, norm, pickPhoto } from "@/lib/photos/tour";
import { httpsImage, parseEvents } from "@/lib/events/parse";

describe("장소 사진 고르기", () => {
  const items = [
    { title: "제주민속오일시장 주차장", firstimage: "http://tong.visitkorea.or.kr/a.jpg", cpyrhtDivCd: "Type3" },
    { title: "제주민속오일시장", firstimage2: "http://tong.visitkorea.or.kr/b.jpg", cpyrhtDivCd: "Type1" },
    { title: "사진 없는 곳", firstimage: "" },
  ];
  it("이름이 같은 곳을 먼저, http는 https로", () => {
    expect(pickPhoto(items, "제주민속오일시장")).toMatchObject({ image: "https://tong.visitkorea.or.kr/b.jpg", credit: "한국관광공사" });
  });
  it("같은 이름이 없으면 우리 이름으로 시작하는 곳만(일부만 겹치는 다른 곳은 안 씀)", () => {
    expect(pickPhoto([items[0]], "제주민속오일시장")?.image).toBe("https://tong.visitkorea.or.kr/a.jpg");
    expect(pickPhoto([{ title: "세화민속오일시장(5일, 0일)", firstimage: "http://t/s.jpg", cpyrhtDivCd: "Type3" }], "민속오일시장")).toBeNull();
  });
  it("공공누리(Type1·3)가 아닌 사진, 사진 없는 곳, 너무 짧은 이름은 빈 칸", () => {
    expect(pickPhoto([{ title: "성산일출봉", firstimage: "http://x/y.jpg", cpyrhtDivCd: "Type2" }], "성산일출봉")).toBeNull();
    expect(pickPhoto(items, "사진 없는 곳")).toBeNull();
    expect(pickPhoto(items, "제")).toBeNull();
    // 작은 사진이 깨질 때를 대비해 큰 사진도 함께 준다
    expect(pickPhoto([{ title: "넥슨뮤지엄", firstimage2: "http://t/s3.png", firstimage: "http://t/s2.png" }], "넥슨뮤지엄")).toMatchObject({ image: "https://t/s3.png", fallback: "https://t/s2.png" });
    // 두 글자 이름은 이름이 같을 때만(카페 → 카페○○ 사진이 붙지 않게)
    expect(pickPhoto([{ title: "카페거리", firstimage: "http://x/c.jpg" }], "카페")).toBeNull();
    expect(pickPhoto([{ title: "서우봉 둘레길", firstimage: "http://x/s.jpg" }], "서우봉")?.image).toBe("https://x/s.jpg");
  });
  it("비교할 때 띄어쓰기·괄호 안 글자는 무시", () => {
    expect(norm("세화 민속오일시장(5일, 0일)")).toBe(norm("세화민속오일시장"));
  });
});

describe("행사 사진", () => {
  it("작은 사진 먼저, 주소가 아니면 없음", () => {
    expect(httpsImage("ftp://x")).toBeNull();
    const [e] = parseEvents([{ contentid: "1", title: "축제", eventstartdate: "20261220", firstimage: "http://t/a.jpg", firstimage2: "http://t/b.jpg" }], "2026-12-18", "2027-01-16", "https://k/?q=");
    expect(e).toMatchObject({ image: "https://t/b.jpg", imageCredit: "한국관광공사" });
    const [n] = parseEvents([{ contentid: "2", title: "사진없음", eventstartdate: "20261220" }], "2026-12-18", "2027-01-16", "https://k/?q=");
    expect(n.image).toBeNull();
  });
});

describe("바꿔 찾을 이름", () => {
  it("오일시장은 민속오일시장·오일장으로, '제주○○'는 '제주시○○'로도", () => {
    expect(nameVariants("세화오일시장")).toEqual(["세화오일시장", "세화민속오일시장", "세화향토오일시장", "세화오일장"]);
    expect(nameVariants("삼무공원 배두리오름")).toEqual(["삼무공원 배두리오름", "배두리오름", "삼무공원"]);
    expect(nameVariants("에이프릴 노형점")).toEqual(["에이프릴 노형점", "에이프릴"]);
    expect(nameVariants("카페일리터 제주노형점")).toEqual(["카페일리터 제주노형점", "카페일리터"]);
    expect(nameVariants("빽다방 탐라도서관8")).toEqual(["빽다방 탐라도서관8", "빽다방"]);
    expect(nameVariants("육필문학관 제주")).toEqual(["육필문학관 제주", "육필문학관"]);
    expect(nameVariants("수목원테마파크 수목원길")).toEqual(["수목원테마파크 수목원길", "수목원길", "수목원테마파크"]);
    expect(nameVariants("제주민속오일시장")).toEqual(["제주민속오일시장", "제주오일장", "제주시민속오일시장"]);
    expect(nameVariants("성산일출봉")).toEqual(["성산일출봉"]);
  });
});
