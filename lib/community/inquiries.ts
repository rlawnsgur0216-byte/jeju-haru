// 앱 안 문의: 로그인한 사람만 쓰고, 자기 문의와 답변만 본다(supabase/migrations/003_inquiries.sql).
export const INQUIRY_BUCKET = "inquiry-photos";
export const INQUIRY_LIMIT = { bodyMin: 5, body: 2000, photos: 3 } as const;

export const INQUIRY_CATEGORIES = [
  { id: "bug", label: "앱 오류" },
  { id: "data", label: "정보가 틀려요" },
  { id: "report", label: "글·사용자 신고" },
  { id: "privacy", label: "개인정보·탈퇴" },
  { id: "etc", label: "기타" },
] as const;
export type InquiryCategory = (typeof INQUIRY_CATEGORIES)[number]["id"];
export const categoryLabel = (id: string) => INQUIRY_CATEGORIES.find((c) => c.id === id)?.label ?? "기타";

export interface Inquiry {
  id: string;
  category: InquiryCategory;
  body: string;
  photos: string[];
  status: "open" | "answered";
  answer: string | null;
  answered_at: string | null;
  created_at: string;
}
export const INQUIRY_SELECT = "id, category, body, photos, status, answer, answered_at, created_at";

export function validateInquiry(category: string, body: string, photoCount: number): string | null {
  if (!INQUIRY_CATEGORIES.some((c) => c.id === category)) return "문의 종류를 골라 주세요.";
  const len = body.trim().length;
  if (len < INQUIRY_LIMIT.bodyMin) return `내용을 ${INQUIRY_LIMIT.bodyMin}자 이상 적어 주세요.`;
  if (len > INQUIRY_LIMIT.body) return `내용은 ${INQUIRY_LIMIT.body}자까지예요.`;
  if (photoCount > INQUIRY_LIMIT.photos) return `사진은 ${INQUIRY_LIMIT.photos}장까지예요.`;
  return null;
}

/** 문의 저장 오류 → 쉬운 말. 표가 아직 없으면(003 실행 전) 따로 알린다. */
export function inquiryError(err: { message?: string; code?: string } | null | undefined, offline = false): string {
  if (offline) return "오프라인이에요. 인터넷이 연결되면 다시 보내 주세요.";
  const m = err?.message ?? "";
  if (err?.code === "42P01" || err?.code === "PGRST205" || /inquiries|Bucket not found/i.test(m)) return "문의 기능을 준비하는 중이에요. 잠시 뒤 다시 시도해 주세요.";
  if (m.includes("RATE_LIMIT_INQUIRY")) return "문의는 하루 10건까지 보낼 수 있어요.";
  if (m.includes("BAD_PHOTO")) return "사진을 올리지 못했어요. 다시 골라 주세요.";
  if (err?.code === "23514") return "내용 길이나 종류가 규칙에 맞지 않아요.";
  if (err?.code === "42501" || /JWT|permission|not authorized/i.test(m)) return "로그인이 풀렸어요. 다시 로그인해 주세요.";
  if (/fetch|network/i.test(m)) return "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  return "보내지 못했어요. 잠시 뒤 다시 시도해 주세요.";
}
