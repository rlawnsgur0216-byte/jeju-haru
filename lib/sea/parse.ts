// 공공데이터포털 응답을 화면용으로 바꾸는 순수 함수(테스트 대상). 네트워크는 service.ts에서만.
import type { AirData, AirGrade, FerryData, FerryIsland, FerrySailing, SunDay, TideDay, TideEvent, Warning, WarningData } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

export class ApiError extends Error {
  constructor(
    message: string,
    /** 승인 전·등록 안 된 키면 true(데모로 보여 준다) */
    public notApproved = false,
    /** 공공데이터포털 오류 코드(예: "05" 제공기관 서버 연결 실패). 화면 안내에 쓴다 */
    public code = "",
  ) {
    super(message);
  }
}

/** 공공데이터포털 응답에서 item 배열을 꺼낸다. 옛 형식({response:{header,body}})과 새 형식({header,body}) 모두. */
export function itemsOf(json: any): any[] {
  const gw = json?.OpenAPI_ServiceResponse?.cmmMsgHeader;
  if (gw) {
    const code = String(gw.returnReasonCode ?? "");
    throw new ApiError(`gateway ${code} ${gw.errMsg ?? ""}`.trim(), code === "30" || code === "20" || code === "31", code);
  }
  const root = json?.response ?? json;
  const code = String(root?.header?.resultCode ?? "");
  // 성공 코드: 기상청 등은 "00", 해양교통안전공단 여객선 API는 "200"(2026-12-17 실제 응답으로 확인)
  if (code && !["00", "0", "000", "200"].includes(code)) {
    if (code === "03") return []; // NODATA
    throw new ApiError(`result ${code} ${root?.header?.resultMsg ?? ""}`.trim(), code === "30" || code === "20", code);
  }
  const items = root?.body?.items;
  const item = items?.item ?? (Array.isArray(items) ? items : null);
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

const pad = (n: number) => String(n).padStart(2, "0");
/** "202612161030", "2026-12-16 10:30", "2026-12-16T10:30" → "2026-12-16 10:30" */
export function normTime(v: unknown): string | null {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length < 12) return null;
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} ${d.slice(8, 10)}:${d.slice(10, 12)}`;
}

// ---------- 기상특보: 특보현황(getPwnStatus) ----------

/** t6(특보발효현황) 글에서 제주가 들어간 특보만 뽑는다. 예: "o 강풍주의보 : 제주도(제주도북부, 제주도동부), 제주도앞바다" */
export function parseWarningText(t6: string): Warning[] {
  const out: Warning[] = [];
  for (const line of String(t6 ?? "").split(/\r?\n/)) {
    const m = line.match(/^\s*o?\s*([가-힣]+?)(주의보|경보)\s*:\s*(.+)$/);
    if (!m) continue;
    const areas = [...m[3].matchAll(/제주[^,()]*(?:\([^)]*\))?/g)].map((x) => x[0].trim());
    if (!areas.length) continue;
    out.push({ name: `${m[1]}${m[2]}`, kind: m[1], level: m[2] as Warning["level"], areas });
  }
  // 경보를 먼저
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "경보" ? -1 : 1));
}

/** 예비특보(t7): "(2) 풍랑 예비특보" 머리줄 아래 "o 12월 17일 새벽(00시~06시) : 지역들" 줄. 제주 지역만 남기고 종류를 앞에 붙인다. */
export function parsePreliminary(t7: string): string[] {
  const out: string[] = [];
  let kind = "";
  for (const raw of String(t7 ?? "").split(/\r?\n/)) {
    const head = raw.match(/^\s*\(\d+\)\s*(.+?예비특보)/);
    if (head) {
      kind = head[1].trim();
      continue;
    }
    const line = raw.replace(/^\s*o\s*/, "").trim();
    const m = line.match(/^(.+?)\s*:\s*(.+)$/);
    if (!m) continue;
    const areas = m[2].match(/제주[^,()]*(?:\([^)]*\))?/g);
    if (!areas) continue;
    out.push(`${kind ? `${kind} · ` : ""}${m[1].trim()} : ${areas.map((x) => x.trim()).join(", ")}`);
  }
  return out;
}

/** 특보현황 목록(최근 7일) 중 가장 최근 발표 하나로 지금 발효 중인 제주 특보를 만든다 */
export function parseWarnings(items: any[]): WarningData {
  const latest = [...items].sort((a, b) => String(b.tmFc ?? "").localeCompare(String(a.tmFc ?? "")))[0];
  if (!latest) return { issuedAt: null, effectiveAt: null, items: [], preliminary: [] };
  return {
    issuedAt: normTime(latest.tmFc),
    effectiveAt: normTime(latest.tmEf),
    items: parseWarningText(latest.t6),
    preliminary: parsePreliminary(latest.t7),
  };
}

// ---------- 미세먼지: 시도별 실시간(getCtprvnRltmMesureDnsty) ----------

const LABELS: AirGrade[] = ["좋음", "보통", "나쁨", "매우나쁨"];
export function airGrade(value: number | null, cuts: number[]): AirGrade | null {
  if (value == null || !Number.isFinite(value)) return null;
  const i = cuts.findIndex((c) => value <= c);
  return LABELS[i < 0 ? 3 : i];
}
const num = (v: unknown) => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || v === "-" || !Number.isFinite(n) ? null : n;
};

export function pickStation(items: any[], prefer: string[]): any | null {
  for (const name of prefer) {
    const hit = items.find((it) => it.stationName === name && num(it.pm10Value) !== null);
    if (hit) return hit;
  }
  return items.find((it) => num(it.pm10Value) !== null) ?? null;
}

export function parseAir(items: any[], prefer: string[], cuts: { pm10: number[]; pm25: number[] }): AirData | null {
  const it = pickStation(items, prefer);
  if (!it) return null;
  const p10 = num(it.pm10Value);
  const p25 = num(it.pm25Value);
  const g10 = airGrade(p10, cuts.pm10);
  const g25 = airGrade(p25, cuts.pm25);
  const rank = (g: AirGrade | null) => (g ? LABELS.indexOf(g) : -1);
  return {
    station: String(it.stationName),
    dataTime: it.dataTime ? String(it.dataTime) : null,
    pm10: { value: p10, grade: g10 },
    pm25: { value: p25, grade: g25 },
    worst: rank(g25) > rank(g10) ? g25 : g10,
  };
}

// ---------- 섬 배편: 운항상태(get-ferry-route-info-v4) ----------

const BLOCKED = /통제|결항|취소|중지|운항불가|비운항/;
const hhmm = (v: unknown) => {
  const d = String(v ?? "").replace(/\D/g, "").padStart(4, "0");
  return d.length >= 4 ? `${d.slice(-4, -2)}:${d.slice(-2)}` : null;
};

/** 응답의 운항상태(출항중·운항중·입항중·기항지도착·완료·데이터미수신)를 쉬운 말로 */
export function ferryStatusLabel(raw: string): string {
  if (raw === "완료") return "운항 완료";
  if (/출항중|운항중|입항중|기항지도착/.test(raw)) return "운항 중";
  if (raw === "데이터미수신" || !raw) return "확인 필요";
  return raw;
}

// 2026-12-17 실제 응답 확인: 한 운항(선박·출항시각·방향)이 상태가 바뀔 때마다 한 줄씩 쌓인다(nvg_stts_chg_dt).
// 그래서 운항마다 가장 마지막 상태 한 줄만 남긴다. 섬은 실제 운항항로(nvg_seawy_nm)로 고른다(면허항로는 "모슬포-마라"인데 가파도로 다니는 배가 있음).
export function parseFerry(items: any[], islands: { id: string; name: string; match: string[] }[], date: string, reasons: Record<string, string> = {}): FerryData {
  const latest = new Map<string, any>();
  for (const it of items) {
    const k = `${it.psnshp_nm ?? ""}|${it.sail_tm ?? ""}|${it.nvg_drc_cd ?? ""}|${it.nvg_seawy_nm ?? it.lcns_seawy_nm ?? ""}`;
    const prev = latest.get(k);
    if (!prev || String(it.nvg_stts_chg_dt ?? "") >= String(prev.nvg_stts_chg_dt ?? "")) latest.set(k, it);
  }
  const rows = [...latest.values()];
  const out: FerryIsland[] = islands.map((isl) => {
    const sailings: FerrySailing[] = rows
      .filter((it) => {
        const route = String(it.nvg_seawy_nm || it.lcns_seawy_nm || "");
        return isl.match.some((m) => route.includes(m));
      })
      .map((it) => {
        const raw = String(it.nvg_stts_nm ?? "").trim();
        const status = BLOCKED.test(raw) ? raw : ferryStatusLabel(raw);
        return {
          time: hhmm(it.sail_tm),
          ship: String(it.psnshp_nm ?? ""),
          route: String(it.nvg_seawy_nm ?? it.lcns_seawy_nm ?? ""),
          status,
          blocked: BLOCKED.test(status),
          reason: reasons[String(it.psnshp_nm ?? "")] ?? null,
        };
      })
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const blocked = sailings.filter((s) => s.blocked).length;
    const summary: FerryIsland["summary"] = !sailings.length ? "none" : blocked === 0 ? "ok" : blocked === sailings.length ? "blocked" : "partial";
    const reason = sailings.find((s) => s.blocked && s.reason)?.reason ?? null;
    return { id: isl.id, name: isl.name, summary, sailings, reason };
  });
  return { date, islands: out };
}

// ---------- 일출·일몰: 위치별 출몰시각(getLCRiseSetInfo, XML만) ----------

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`))?.[1] ?? null;

export function parseSunXml(xml: string): { sunrise: string | null; sunset: string | null } {
  const code = tag(xml, "resultCode") ?? tag(xml, "returnReasonCode");
  if (tag(xml, "returnReasonCode")) {
    const c = tag(xml, "returnReasonCode")!;
    throw new ApiError(`gateway ${c}`, c === "30" || c === "20");
  }
  if (code && code !== "00") throw new ApiError(`result ${code}`);
  const t = (v: string | null) => (v && /^\d{4,6}$/.test(v.trim()) ? `${v.trim().slice(0, 2)}:${v.trim().slice(2, 4)}` : null);
  return { sunrise: t(tag(xml, "sunrise")), sunset: t(tag(xml, "sunset")) };
}

export function sunDay(date: string, xml: string): SunDay {
  return { date, ...parseSunXml(xml) };
}

// ---------- 물때: 조석예보 고·저조(GetTideFcstHghLwApiService) ----------

/** extrSe: 1 오전 고조, 2 오전 저조, 3 오후 고조, 4 오후 저조 */
export function parseTide(items: any[], date: string): TideDay {
  const events: TideEvent[] = items
    .map((it) => {
      const t = normTime(it.predcDt);
      const se = Number(it.extrSe);
      if (!t || ![1, 2, 3, 4].includes(se)) return null;
      return { day: t.slice(0, 10), time: t.slice(11), type: se % 2 === 1 ? "high" : "low", level: num(it.predcTdlvVl) } as TideEvent & { day: string };
    })
    .filter((e): e is TideEvent & { day: string } => !!e && e.day === date)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map(({ time, type, level }) => ({ time, type, level }));
  return { date, events };
}

export const pad2 = pad;
