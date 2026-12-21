// 검색어 판단에 쓰는 낱말 목록을 한 곳에 모은다(2026-12-18 Phase 1).
// - 생활 단어: 앱이 가진 자료(배출 규칙·장터·행사)로 바로 답할 수 있는 말 → 장소 결과 위에 "정답 카드"
// - 일반 단어: 가게·시설 종류("카페", "편의점")라 이름 일치보다 가까운 순이 맞는 말 → 거리순 유지
// 배출 품목 이름은 data/waste-rules.json의 품목 이름(label·chip)을 그대로 쓰고, 여기서 새 품목·새 규칙을 만들지 않는다.
import { wasteData } from "../waste";

/** 비교용: 띄어쓰기·특수문자 없애고 소문자 */
export function normQuery(s: string): string {
  return s.replace(/[^0-9a-z가-힣]/gi, "").toLowerCase();
}

/** 생활 단어 뒤에 흔히 붙는 말("스티로폼 언제 버려", "플라스틱 배출 요일")은 떼고 본다 */
const TAIL = /(배출일|배출요일|배출|버리는날|버리는요일|버리기|버려요|버려|버리|언제|요일|날짜|시간|가능|되나요|돼|되)+$/;

export function coreWord(q: string): string {
  const n = normQuery(q);
  const cut = n.replace(TAIL, "");
  return cut.length >= 2 ? cut : n;
}

/** 배출 품목 이름 → 품목 id. 규칙 파일의 label·chip에서 만들고, 줄임말 몇 개만 더한다(뜻을 바꾸지 않는 같은 이름) */
const ITEM_ALIASES: Record<string, string[]> = {
  // 페트병은 플라스틱에 포함: 이 말로 찾아도 플라스틱 답을 보여 준다
  plastic: ["플라스틱류", "페트", "페트병", "투명페트", "투명페트병"],
  general: ["종량제", "종량제봉투", "일반쓰레기"],
  food: ["음식물", "음식물쓰레기"],
  can: ["캔", "고철"],
  glass: ["병류", "유리병"],
  paper: ["종이"],
  vinyl: ["비닐"],
};
export const WASTE_ITEM_WORDS: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const it of wasteData.items) {
    for (const w of [it.label, it.chip, ...(ITEM_ALIASES[it.id] ?? [])]) {
      // "일반·음식물", "캔·병"처럼 묶인 칩 이름은 묶음 그대로만 쓴다
      const k = normQuery(w);
      if (k && !m.has(k)) m.set(k, it.id);
    }
  }
  return m;
})();

/** 배출 전체를 묻는 말 */
export const WASTE_GENERAL_WORDS = ["배출", "쓰레기", "분리수거", "분리배출", "재활용", "클린하우스", "쓰레기배출", "오늘배출"];
/** 오일장 */
export const MARKET_WORDS = ["장날", "오일장", "오일시장", "민속오일장", "민속오일시장", "오늘장날", "오늘장"];
/** 행사 */
export const EVENT_WORDS = ["행사", "축제", "공연", "전시", "전시회", "제주행사", "이번주말", "주말행사", "이번주말행사"];

/** 가게·시설 종류 낱말(검색어가 이것과 똑같으면 거리순). 지역 이름이 붙은 말("협재 카페")은 이름 일치 규칙을 따른다 */
export const GENERIC_PLACE_WORDS = [
  "카페", "커피", "식당", "맛집", "음식점", "밥집", "편의점", "약국", "병원", "의원", "치과", "마트", "슈퍼", "하나로마트",
  "주유소", "은행", "atm", "빵집", "베이커리", "술집", "치킨", "피자", "세탁소", "빨래방", "코인세탁", "미용실", "주차장",
  "숙소", "호텔", "게스트하우스", "펜션", "해수욕장", "해변", "오름", "공원", "도서관", "시장", "관광지", "박물관", "미술관", "우체국",
];

export type AnswerTopic = { kind: "waste-item"; itemId: string } | { kind: "waste" } | { kind: "market" } | { kind: "event" };

/** 검색어가 앱 자료로 바로 답할 수 있는 생활 단어면 어떤 정답 카드를 보일지 */
export function answerTopic(query: string): AnswerTopic | null {
  // 검색어 그대로와, 뒤에 붙은 말("배출", "언제")을 뗀 말 둘 다 본다
  for (const w of new Set([normQuery(query), coreWord(query)])) {
    if (!w) continue;
    const item = WASTE_ITEM_WORDS.get(w);
    if (item) return { kind: "waste-item", itemId: item };
    if (WASTE_GENERAL_WORDS.includes(w)) return { kind: "waste" };
    if (MARKET_WORDS.includes(w)) return { kind: "market" };
    if (EVENT_WORDS.includes(w)) return { kind: "event" };
  }
  return null;
}

export function isGenericPlaceWord(query: string): boolean {
  return GENERIC_PLACE_WORDS.includes(normQuery(query));
}

/** 주소의 ?q= 값을 검색어로: 제어 문자를 지우고 공백을 하나로, 서버 질문 한도(LIMITS.userChars, 300자)로 자른다. 이상하면 "" */
export function cleanQuery(raw: string | null | undefined, max = 300): string {
  if (typeof raw !== "string") return "";
  // eslint-disable-next-line no-control-regex -- 제어 문자 제거
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
}
