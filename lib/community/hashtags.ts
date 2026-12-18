// 해시태그: 글 본문에 쓴 "#오름"처럼 #로 시작하는 낱말. 서버 표는 바꾸지 않고 본문에서 그때그때 읽는다.
// 한글·영문·숫자·밑줄만 태그로 본다(최대 20자). 같은 태그는 한 번만.

const TAG_RE = /#([0-9A-Za-z_가-힣]{1,20})/g;

/** 글쓰기 창에서 바로 고를 수 있는 기본 태그 */
export const SUGGESTED_TAGS = ["한달살기", "오름", "오일장", "바다", "카페", "산책", "맛집", "아이와함께", "비오는날", "올레길", "귤", "축제"] as const;

export function extractTags(body: string): string[] {
  const out: string[] = [];
  for (const m of body.matchAll(TAG_RE)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** 화면에 그릴 때: 글자 조각과 태그 조각으로 나눈다 */
export function splitBody(body: string): { text: string; tag?: string }[] {
  const parts: { text: string; tag?: string }[] = [];
  let last = 0;
  for (const m of body.matchAll(TAG_RE)) {
    const i = m.index ?? 0;
    if (i > last) parts.push({ text: body.slice(last, i) });
    parts.push({ text: m[0], tag: m[1] });
    last = i + m[0].length;
  }
  if (last < body.length) parts.push({ text: body.slice(last) });
  return parts;
}

/** 커서 바로 앞에서 쓰고 있는 태그(예: "#오" → "오"). 없으면 null */
export function typingTag(body: string, cursor: number): string | null {
  const m = body.slice(0, cursor).match(/#([0-9A-Za-z_가-힣]{0,20})$/);
  return m ? m[1] : null;
}

/** 고른 태그 넣기: 쓰고 있던 "#오"는 "#오름 "으로 바꾸고, 아니면 끝에 붙인다. 이미 있으면 그대로. */
export function insertTag(body: string, cursor: number, tag: string): { body: string; cursor: number } {
  const typing = typingTag(body, cursor);
  if (typing !== null) {
    const start = cursor - typing.length - 1;
    const next = `${body.slice(0, start)}#${tag} ${body.slice(cursor).replace(/^\s+/, "")}`;
    return { body: next, cursor: start + tag.length + 2 };
  }
  if (extractTags(body).includes(tag)) return { body, cursor };
  const sep = body === "" || /\s$/.test(body) ? "" : " ";
  const next = `${body}${sep}#${tag} `;
  return { body: next, cursor: next.length };
}

/** 검색어 다듬기: 앞의 #과 띄어쓰기 무시, 소문자 */
export const normQuery = (q: string) => q.trim().replace(/^#+/, "").replace(/\s+/g, "").toLowerCase();

export interface Searchable {
  body: string;
  tag_name?: string | null;
}

/** 글이 검색어에 맞는지: 본문(띄어쓰기 무시)·태그·장소/행사 이름 중 하나에 들어 있으면 */
export function matchesQuery(p: Searchable, q: string): boolean {
  const n = normQuery(q);
  if (!n) return true;
  const hay = `${p.body} ${p.tag_name ?? ""}`.replace(/\s+/g, "").toLowerCase();
  return hay.includes(n);
}

/** 관련 검색어: 글에 쓰인 태그와 장소·행사 이름 중 검색어가 들어간 것(많이 쓰인 순). 검색어가 없으면 인기 태그. */
export function relatedTerms(posts: Searchable[], q: string, limit = 8): { term: string; count: number; isTag: boolean }[] {
  const n = normQuery(q);
  const count = new Map<string, { count: number; isTag: boolean }>();
  const add = (term: string, isTag: boolean) => {
    const c = count.get(term);
    count.set(term, { count: (c?.count ?? 0) + 1, isTag: c?.isTag || isTag });
  };
  // 한 글은 같은 낱말을 한 번만 센다(태그와 장소 이름이 같아도)
  for (const p of posts) {
    const seen = new Set<string>();
    for (const t of extractTags(p.body)) if (!seen.has(t)) (seen.add(t), add(t, true));
    if (p.tag_name && !seen.has(p.tag_name)) add(p.tag_name, false);
  }
  for (const t of SUGGESTED_TAGS) if (!count.has(t)) count.set(t, { count: 0, isTag: true });
  return [...count.entries()]
    .filter(([term]) => !n || (term.replace(/\s+/g, "").toLowerCase().includes(n) && term.replace(/\s+/g, "").toLowerCase() !== n))
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], "ko"))
    .slice(0, limit)
    .map(([term, v]) => ({ term, count: v.count, isTag: v.isTag }));
}
