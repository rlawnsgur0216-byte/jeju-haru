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
