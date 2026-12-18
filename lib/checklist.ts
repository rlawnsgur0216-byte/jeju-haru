// 입주 첫 주 체크리스트: 항목은 data/start-checklist.json(사용자가 공식 자료로 채움), 체크 상태는 이 기기에만 저장한다.
import raw from "@/data/start-checklist.json";
import { toValidYmd, type Ymd } from "./date";

export const CHECK_KEY = "jh.start.done";

export interface CheckItem {
  id: string;
  title: string;
  body: string;
  sourceUrl: string | null;
  sourceName: string;
  verifiedAt: Ymd | null;
  link: string | null;
  example: boolean;
  /** 출처 주소와 확인일이 모두 있어야 체크할 수 있다 */
  checkable: boolean;
}

const httpsUrl = (v: unknown): string | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};
const appPath = (v: unknown): string | null => (typeof v === "string" && /^\/[A-Za-z0-9/_#?=&-]*$/.test(v) ? v : null);

/** 파일 항목을 검사해서 화면용으로. id·title이 없는 항목은 뺀다 */
export function parseChecklist(file: { items?: unknown[] } = raw): CheckItem[] {
  const seen = new Set<string>();
  const out: CheckItem[] = [];
  for (const it of file.items ?? []) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    if (typeof o.id !== "string" || !o.id || typeof o.title !== "string" || !o.title || seen.has(o.id)) continue;
    seen.add(o.id);
    const sourceUrl = httpsUrl(o.sourceUrl);
    const verifiedAt = toValidYmd(o.verifiedAt);
    out.push({
      id: o.id,
      title: o.title,
      body: typeof o.body === "string" ? o.body : "",
      sourceUrl,
      sourceName: typeof o.sourceName === "string" ? o.sourceName : "",
      verifiedAt,
      link: appPath(o.link),
      example: o.example === true,
      checkable: !!sourceUrl && !!verifiedAt,
    });
  }
  return out;
}

export const CHECKLIST: CheckItem[] = parseChecklist();

/** 저장된 체크 기록 읽기(깨진 값은 빈 목록) */
export function parseDone(rawDone: string | null): string[] {
  try {
    const v = rawDone ? JSON.parse(rawDone) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 200) : [];
  } catch {
    return [];
  }
}

/** 체크/해제. 체크할 수 없는 항목(확인 필요)은 바꾸지 않는다 */
export function toggleDone(done: string[], item: CheckItem): string[] {
  if (!item.checkable) return done;
  return done.includes(item.id) ? done.filter((x) => x !== item.id) : [...done, item.id];
}
