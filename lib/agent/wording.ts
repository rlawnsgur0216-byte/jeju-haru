// 화면에 쓰는 말 통일: 페트병은 플라스틱에 포함해서 "플라스틱"이라고만 말한다(2026-12-22 사용자 결정).
const PET = "(?:투명\\s*)?페트(?:병)?(?:류)?";
const PLASTIC = "플라스틱(?:류)?";
const JOIN = "\\s*(?:와|과|이랑|랑|하고|및|·|,|/)\\s*";

/** AI 답에 "페트병"이 섞여 나오면 "플라스틱"으로 바꾼다. "플라스틱류와 투명 페트병"처럼 나란히 나오면 하나로 합친다 */
export function sayPlastic(text: string): string {
  return text
    .replace(new RegExp(PLASTIC + JOIN + PET, "g"), "플라스틱")
    .replace(new RegExp(PET + JOIN + PLASTIC, "g"), "플라스틱")
    .replace(new RegExp(PLASTIC + "\\s*\\(" + PET + "(?:\\s*포함)?\\)", "g"), "플라스틱")
    .replace(new RegExp(PET, "g"), "플라스틱");
}
