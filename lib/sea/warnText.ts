// 특보를 사람 말로: AI 도구 결과·데모 답변·화면이 같은 문장을 쓰도록 한 곳에 둔다.
import type { WarningData } from "./types";

const KINDS = ["태풍", "풍랑", "강풍", "호우", "대설", "한파", "폭염", "건조", "황사", "해일", "지진해일"] as const;

/** "풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 제주도앞바다(...)" → "12월 19일 새벽(00시~06시) 풍랑 예비특보(제주도앞바다(...))" */
export function preliminaryShort(line: string): string {
  const m = line.match(/^(.+?예비특보)\s*·\s*(.+?)\s*:\s*(.+)$/);
  return m ? `${m[2]} ${m[1]}(${m[3]})` : line;
}

/** 지금 발효 중 + 다가오는 예비특보를 한두 문장으로. 자료가 없으면(null) null. */
export function warningSentence(w: WarningData | null | undefined): string | null {
  if (!w) return null;
  const now = w.items.length
    ? `지금 제주에 ${w.items.map((x) => `${x.name}(${x.areas.join(", ")})`).join(", ")}가 발효 중이에요.`
    : "지금 제주에 발효 중인 기상특보는 없어요.";
  const pre = w.preliminary.length ? ` 다만 ${w.preliminary.map(preliminaryShort).join(", ")}가 예고돼 있어요.` : "";
  return now + pre;
}

/** 사용자가 말한 특보(예: "태풍 주의보 중인데")가 실제 발효 중인 특보에 없으면, 바로잡을 특보 종류를 돌려준다. */
export function wrongPremise(text: string, w: WarningData | null | undefined): string | null {
  if (!w) return null;
  const said = KINDS.find((k) => new RegExp(`${k}\\s*(주의보|경보|특보)`).test(text)) ?? (/(주의보|경보|특보)\s*(중|발효|떴|났|내렸)/.test(text) ? "특보" : null);
  if (!said) return null;
  const active = w.items.some((x) => said === "특보" || x.kind.includes(said) || x.name.includes(said));
  return active ? null : said;
}

/** "풍랑 예비특보 · 12월 19일 새벽(00시~06시) : 구역" → "풍랑 예비특보(19일 새벽)" */
export function prelimCompact(line: string): string {
  const m = /^(\S+)\s*예비특보\s*·\s*(\d+)월\s*(\d+)일\s*([가-힣]+)?/.exec(line);
  return m ? `${m[1]} 예비특보(${m[3]}일${m[4] ? ` ${m[4]}` : ""})` : line.split(":")[0].trim();
}

/** 같은 종류 예비특보는 한 덩어리로: ["풍랑 예비특보(19일 새벽·오전)"]. filter가 있으면 그 종류만 */
export function groupPreliminary(lines: string[], filter?: RegExp): { kind: string; whens: string[]; text: string }[] {
  const groups = new Map<string, string[]>();
  for (const l of lines.filter((x) => !filter || filter.test(x))) {
    const m = /^(.+ 예비특보)\((.+)\)$/.exec(prelimCompact(l));
    const [k, when] = m ? [m[1], m[2]] : [prelimCompact(l), ""];
    const list = groups.get(k) ?? [];
    if (when && !list.includes(when)) list.push(when);
    groups.set(k, list);
  }
  return [...groups].map(([kind, whens]) => ({
    kind,
    whens,
    text: whens.length ? `${kind}(${whens.map((x, i) => (i === 0 ? x : x.replace(/^\d+일\s*/, ""))).join("·")})` : kind,
  }));
}

/** 구역 이름을 짧게: "제주도앞바다(제주도서부앞바다)" → "서부 앞바다", "제주도남서쪽안쪽먼바다, 제주도남서쪽바깥먼바다" → "남서쪽 먼바다" */
export function prelimArea(line: string): string {
  const raw = line.split(":").slice(1).join(":").trim();
  if (!raw) return "";
  const out: string[] = [];
  for (const part of raw.split(/,\s*/)) {
    const inner = /\(([^)]+)\)/.exec(part)?.[1] ?? part; // 괄호 안이 더 자세한 구역
    const name = inner
      .replace(/^제주도/, "")
      .replace(/(안쪽|바깥)(?=먼바다)/, "")
      .replace(/(앞바다|먼바다)$/, " $1")
      .trim();
    const label = name || "제주 전체";
    if (!out.includes(label)) out.push(label);
  }
  return out.join(", ");
}

/** 예비특보 한 줄 → { when: "19일 새벽", kind: "풍랑 예비특보", area: "남서쪽 먼바다" } */
export function prelimParts(line: string): { when: string; kind: string; area: string } {
  const m = /^(.+ 예비특보)\((.+)\)$/.exec(prelimCompact(line));
  return { kind: m ? m[1] : prelimCompact(line), when: m ? m[2] : "", area: prelimArea(line) };
}
