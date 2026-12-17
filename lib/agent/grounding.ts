// 환각 검사: AI 답에 나온 숫자·장소 이름이 근거(도구 결과, 사용자 말, 상황 문장, 앞선 답)에 있는지 확인한다.
// 완벽한 사실 검증은 아니고, "자료에 없는 숫자·장소를 지어낸" 흔한 경우를 잡는 안전망이다.

/** 시스템 규칙이 직접 알려 주는 숫자(119·112 신고, 강풍 기준 14m/s). */
const ALLOWED_NUMBERS = new Set([119, 112, 14]);
/** 1~7은 개수·요일·"한 번" 같은 말에 흔해 검사하지 않는다. */
const SMALL = 7;

/** 장소 이름처럼 보이는 말(○○오일시장, ○○해수욕장, ○○오름 …). 바로 앞이 한글이어야 이름으로 본다. */
const PLACE_RE = /[가-힣]{2,10}(?:민속오일시장|오일시장|오일장|해수욕장|오름|해변|폭포|시장)/g;
const PLACE_SUFFIX = /(?:민속오일시장|오일시장|오일장|해수욕장|오름|해변|폭포|시장)$/;

const NUM_RE = /\d+(?:\.\d+)?/g;

function numbersIn(text: string): number[] {
  return (text.match(NUM_RE) ?? []).map(Number).filter((n) => Number.isFinite(n));
}

export interface GroundingResult {
  ok: boolean;
  /** 근거에서 찾지 못한 값(사용자에게 보여 줄 말) */
  missing: string[];
}

/**
 * answer의 숫자·장소 이름이 evidence(근거 글 모음)에 있는지 본다.
 * - 숫자: 그대로 있거나, 반올림 값이거나, 24시간↔12시간 바꾼 값이면 통과.
 * - 장소: 이름 전체 또는 이름 앞부분(접미사 뺀 것, 2글자 이상)이 근거에 있으면 통과.
 */
export function checkGrounding(answer: string, evidence: string[]): GroundingResult {
  const corpus = evidence.join("\n");
  const known = new Set(numbersIn(corpus));
  const rounded = new Set([...known].map((n) => Math.round(n)));
  const missing: string[] = [];

  for (const raw of answer.match(NUM_RE) ?? []) {
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    if (Number.isInteger(n) && n <= SMALL) continue;
    if (ALLOWED_NUMBERS.has(n) || known.has(n)) continue;
    if (Number.isInteger(n) && (rounded.has(n) || (n <= 12 && (known.has(n + 12) || (n === 12 && known.has(0)))))) continue;
    if (!missing.includes(raw)) missing.push(raw);
  }

  for (const name of answer.match(PLACE_RE) ?? []) {
    if (corpus.includes(name)) continue;
    const stem = name.replace(PLACE_SUFFIX, "");
    if (stem.length >= 2 && corpus.includes(stem)) continue;
    if (!missing.includes(name)) missing.push(name);
  }

  return { ok: missing.length === 0, missing };
}
