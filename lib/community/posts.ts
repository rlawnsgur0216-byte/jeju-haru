// 커뮤니티 글: 모양, 입력 검사, 오류 문구. 화면·시험이 같이 쓰는 순수 함수만 둔다(서버·DB 호출 없음).
// 저장 규칙(docs/community-design.md): 장소는 사용자가 적은 이름 글자만, 좌표·카카오 장소 ID는 저장하지 않는다.
// 사진은 올리기 전에 기기에서 줄이고 위치정보(EXIF)를 지운 JPG만, 글마다 최대 4장(supabase/migrations/002_posts_photos.sql).

export type TagType = "event" | "market" | "place" | "free";
export type Visibility = "public" | "private";

export const TAG_LABEL: Record<TagType, string> = { event: "행사", market: "오일장", place: "장소", free: "일상" };

export const LIMIT = { body: 1000, bodyMin: 2, tagName: 40, nickname: 20, photos: 4 } as const;

/** 사진 저장소 이름(비공개, 서명된 임시 주소로만 열림) */
export const PHOTO_BUCKET = "post-photos";

export const REPORT_REASONS = [
  { id: "spam", label: "광고·도배" },
  { id: "abuse", label: "욕설·비하" },
  { id: "privacy", label: "개인정보 노출" },
  { id: "false", label: "사실과 다른 내용" },
  { id: "etc", label: "기타" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["id"];

export interface Post {
  id: string;
  user_id: string;
  body: string;
  tag_type: TagType;
  tag_ref: string | null;
  tag_name: string | null;
  visited_on: string | null;
  visibility: Visibility;
  photos: string[];
  hidden: boolean;
  created_at: string;
  updated_at: string;
  /** 글쓴이가 고른 경우에만: "제주살이 3개월째" 같은 대략 문구(004 SQL 적용 전에는 없음) */
  jeju_career?: string | null;
  /** 좋아요 개수(005 SQL 적용 전에는 없음 → 좋아요 버튼 숨김) */
  like_count?: number;
  author: { nickname: string } | null;
}

/** posts를 읽을 때 쓰는 열(작성자 닉네임 포함). profiles와 관계가 둘(작성자·신고)이라 외래키 이름으로 고른다.
 *  열 이름 대신 *: 경력 열(004 SQL)을 적용하기 전에도 같은 요청이 실패하지 않게 */
export const POST_SELECT = "*, author:profiles!posts_user_id_fkey(nickname)";

/** 경력 문구 모양(lib/stay.ts careerLabel이 만드는 것과 같고, DB 검사와도 같다) */
export const CAREER_RE = /^제주살이 \d{1,3}(일|개월|년)째$/;

export interface PostInput {
  body: string;
  tag_type: TagType;
  tag_ref: string | null;
  tag_name: string | null;
  visited_on: string | null;
  visibility: Visibility;
  photos: string[];
  jeju_career?: string | null;
}

/** 아주 기본적인 욕설 거르기(완벽하지 않음. 신고 3건 자동 숨김이 함께 막는다). */
const BANNED = ["시발", "씨발", "ㅅㅂ", "병신", "ㅂㅅ", "개새끼", "좆", "존나", "지랄", "미친놈", "미친년"];

const PHONE_RE = /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/;

/** 글 입력 검사. 문제가 없으면 null, 있으면 사용자에게 보여 줄 문장. */
export function validatePost(p: PostInput, today?: string): string | null {
  const body = p.body.trim();
  if (body.length < LIMIT.bodyMin) return `글을 ${LIMIT.bodyMin}자 이상 적어 주세요.`;
  if (body.length > LIMIT.body) return `글은 ${LIMIT.body}자까지 쓸 수 있어요.`;
  if (p.photos.length > LIMIT.photos) return `사진은 ${LIMIT.photos}장까지 올릴 수 있어요.`;
  const name = (p.tag_name ?? "").trim();
  if (!name && p.tag_type !== "free") return "어디에 다녀왔는지(행사·오일장·장소)를 골라 주세요. 고르기 싫으면 '일상'을 고르세요.";
  if (name.length > LIMIT.tagName) return `장소 이름은 ${LIMIT.tagName}자까지예요.`;
  if ((p.tag_type === "event" || p.tag_type === "market") && !p.tag_ref) return "목록에서 행사나 오일장을 골라 주세요.";
  const text = `${body} ${name}`.replace(/\s/g, "");
  if (BANNED.some((w) => text.includes(w))) return "다른 사람이 불쾌할 수 있는 말이 들어 있어요. 고쳐서 올려 주세요.";
  if (PHONE_RE.test(body)) return "전화번호 같은 개인정보는 올리지 말아 주세요.";
  if (p.visited_on && today && p.visited_on > today) return "다녀온 날은 오늘이나 그 전으로 골라 주세요.";
  if (p.jeju_career && !CAREER_RE.test(p.jeju_career)) return "제주살이 경력을 다시 골라 주세요.";
  return null;
}

/** DB·네트워크 오류를 쉬운 문장으로. */
export function friendlyError(err: { message?: string; code?: string } | null | undefined, offline = false): string {
  if (offline) return "오프라인이에요. 인터넷이 연결되면 다시 시도해 주세요.";
  const m = err?.message ?? "";
  if (m.includes("RATE_LIMIT")) return "글은 하루에 20개까지 쓸 수 있어요. 내일 다시 올려 주세요.";
  if (m.includes("DUPLICATE")) return "같은 글을 이미 올렸어요.";
  if (err?.code === "23505") return "이미 신고한 글이에요.";
  if (m.includes("BAD_PHOTO")) return "사진을 올리지 못했어요. 다시 골라 주세요.";
  if (err?.code === "23514") return "글 길이나 항목이 규칙에 맞지 않아요. 다시 확인해 주세요.";
  if (err?.code === "42501" || /JWT|permission|not authorized/i.test(m)) return "로그인이 풀렸어요. 다시 로그인해 주세요.";
  if (/fetch|network|Failed to fetch/i.test(m)) return "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  return "처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
}

/** 로그인 뒤 돌아갈 주소: 우리 사이트 안의 경로만 허용(다른 사이트로 보내는 공격 방지). */
export function safeNext(next: string | null | undefined, fallback = "/me"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/** 장소 태그를 누르면 카카오맵 검색으로(이름만 넘기고 결과는 저장하지 않는다). */
export function placeSearchUrl(name: string): string {
  return `https://map.kakao.com/?q=${encodeURIComponent(`제주 ${name}`)}`;
}

/** "3분 전", "어제", "12월 3일" */
export function timeAgo(iso: string, now: Date): string {
  const t = new Date(iso).getTime();
  const s = Math.max(0, Math.round((now.getTime() - t) / 1000));
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  if (s < 86400 * 2) return "어제";
  const d = new Date(t + 9 * 3600 * 1000); // KST
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}
