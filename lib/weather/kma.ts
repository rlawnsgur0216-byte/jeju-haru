// 기상청 단기·중기예보 API 호출과 응답 정리. 서버에서만 import 한다.
import kma from "@/data/kma.json";
import { kst, addDays, diffDays, type Ymd } from "../date";
import type { Cond, DaySummary, HourSlot, RestOfToday, TimelineSlot } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
const compact = (ymd: Ymd) => ymd.replaceAll("-", "");
const expand = (yyyymmdd: string) => `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;

// ---------- 발표 시각 계산 (순수 함수, 테스트 대상) ----------

/** 단기예보: 02,05,...,23시 발표, 발표 후 10분 뒤부터 조회 */
export function vilageBase(now: Date): { date: Ymd; time: string } {
  const k = kst(now);
  const mins = k.hour * 60 + k.minute;
  const hours = kma.short_term.vilage_base_times.map((t) => Number(t.slice(0, 2)));
  let pick: number | null = null;
  for (const h of hours) if (mins >= h * 60 + kma.short_term.vilage_available_after_min) pick = h;
  if (pick === null) return { date: addDays(k.ymd, -1), time: "2300" };
  return { date: k.ymd, time: `${pad(pick)}00` };
}

/**
 * 오늘 02시 발표: 최신 발표가 오늘 05시 이후면 오늘의 지난 시간·최고·최저(TMN 06시, TMX 15시)가 빠지므로
 * 오늘 칸만 채우려고 한 번 더 받는다. 최신이 이미 02시거나 전날 23시면 필요 없음(null).
 */
export function earlyVilageBase(now: Date): { date: Ymd; time: string } | null {
  const vb = vilageBase(now);
  return vb.date === kst(now).ymd && vb.time !== "0200" ? { date: vb.date, time: "0200" } : null;
}

/** 오늘 칸: 02시 발표 위에 최신 발표를 덮는다(같은 시각은 최신 값 우선) */
export function mergeDay(early: Map<string, Record<string, string>> | undefined, latest: Map<string, Record<string, string>> | undefined) {
  if (!early) return latest;
  const out = new Map<string, Record<string, string>>();
  for (const [t, v] of early) out.set(t, { ...v });
  for (const [t, v] of latest ?? []) out.set(t, { ...(out.get(t) ?? {}), ...v });
  return out;
}

/** 초단기실황: 매시 정시 자료, 40분 이후 조회 */
export function ncstBase(now: Date): { date: Ymd; time: string } {
  const k = kst(now);
  let { ymd } = k;
  let hour = k.hour;
  if (k.minute < kma.short_term.ncst_available_after_min) {
    hour -= 1;
    if (hour < 0) {
      hour = 23;
      ymd = addDays(ymd, -1);
    }
  }
  return { date: ymd, time: `${pad(hour)}00` };
}

/** 중기예보: 2026-11-26부터 18시 1회 발표. 18:10 전이면 전날 18시 자료 */
export function midTmFc(now: Date): { date: Ymd; tmFc: string } {
  const k = kst(now);
  const date = k.hour * 60 + k.minute >= 18 * 60 + 10 ? k.ymd : addDays(k.ymd, -1);
  return { date, tmFc: `${compact(date)}1800` };
}

// ---------- 호출 ----------

export class KmaError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

export interface KmaItem {
  category: string;
  fcstDate?: string;
  fcstTime?: string;
  fcstValue?: string;
  obsrValue?: string;
  baseDate?: string;
  baseTime?: string;
}

async function call(baseUrl: string, op: string, params: Record<string, string>, key: string) {
  const qs = new URLSearchParams({ pageNo: "1", numOfRows: "1000", dataType: "JSON", ...params });
  // 포털 키가 이미 인코딩된 값(%)이면 그대로, 아니면 인코딩해서 붙인다.
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const url = `${baseUrl}/${op}?serviceKey=${keyPart}&${qs.toString()}`;
  const res = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(8000) });
  const text = await res.text();
  if (!res.ok) throw new KmaError(`기상청 응답 오류 HTTP ${res.status}`);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    // 키 오류 등은 JSON 요청에도 XML로 온다.
    const m = text.match(/<returnAuthMsg>([^<]+)<\/returnAuthMsg>|<resultMsg>([^<]+)<\/resultMsg>/);
    throw new KmaError(`기상청 응답을 읽지 못함: ${m?.[1] ?? m?.[2] ?? "형식 오류"}`);
  }
  const body = json as { response?: { header?: { resultCode?: string; resultMsg?: string }; body?: { items?: { item?: unknown[] } } } };
  const code = body.response?.header?.resultCode;
  if (code !== "00") throw new KmaError(`기상청 오류 ${code}: ${body.response?.header?.resultMsg ?? ""}`, code);
  return (body.response?.body?.items?.item ?? []) as Record<string, unknown>[];
}

// ---------- 정리 ----------

export function condFrom(sky: number | null, pty: number | null): Cond {
  if (pty && pty > 0) {
    if (pty === 1 || pty === 5) return "rain";
    if (pty === 2 || pty === 6) return "sleet";
    if (pty === 3 || pty === 7) return "snow";
    if (pty === 4) return "shower";
  }
  if (sky === 1) return "clear";
  if (sky === 3) return "mostly-cloudy";
  if (sky === 4) return "cloudy";
  return "unknown";
}

export function condFromText(t: string | undefined): Cond {
  if (!t) return "unknown";
  if (t.includes("소나기")) return "shower";
  if (t.includes("비/눈") || t.includes("눈/비")) return "sleet";
  if (t.includes("비")) return "rain";
  if (t.includes("눈")) return "snow";
  if (t.includes("흐림")) return "cloudy";
  if (t.includes("구름많")) return "mostly-cloudy";
  if (t.includes("맑")) return "clear";
  return "unknown";
}

type Grid = Map<string, Map<string, Record<string, string>>>; // date -> HHMM -> category -> value

export function groupVilage(items: KmaItem[]): Grid {
  const g: Grid = new Map();
  for (const it of items) {
    if (!it.fcstDate || !it.fcstTime || it.fcstValue === undefined) continue;
    const date = expand(it.fcstDate);
    if (!g.has(date)) g.set(date, new Map());
    const day = g.get(date)!;
    if (!day.has(it.fcstTime)) day.set(it.fcstTime, {});
    day.get(it.fcstTime)![it.category] = it.fcstValue;
  }
  return g;
}

const num = (v: string | undefined) => {
  if (v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > -900 && n < 900 ? n : null;
};

export function summarizeShortDay(date: Ymd, day: Map<string, Record<string, string>>): DaySummary | null {
  if (!day.get("1200")) return null;
  const temps: number[] = [];
  const winds: number[] = [];
  const pops: number[] = [];
  let tmax: number | null = null;
  let tmin: number | null = null;
  const ptyCount = new Map<number, number>();
  const skyCount = new Map<number, number>();
  for (const [time, v] of day) {
    const t = num(v.TMP);
    if (t !== null) temps.push(t);
    const w = num(v.WSD);
    if (w !== null) winds.push(w);
    const p = num(v.POP);
    if (p !== null) pops.push(p);
    if (v.TMX) tmax = num(v.TMX);
    if (v.TMN) tmin = num(v.TMN);
    const hh = Number(time.slice(0, 2));
    if (hh >= 6 && hh <= 21) {
      const pty = num(v.PTY) ?? 0;
      if (pty > 0) ptyCount.set(pty, (ptyCount.get(pty) ?? 0) + 1);
      const sky = num(v.SKY);
      if (sky !== null) skyCount.set(sky, (skyCount.get(sky) ?? 0) + 1);
    }
  }
  const mode = (m: Map<number, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const pty = mode(ptyCount);
  return {
    date,
    cond: condFrom(mode(skyCount), pty),
    tmax: tmax ?? (temps.length ? Math.max(...temps) : null),
    tmin: tmin ?? (temps.length ? Math.min(...temps) : null),
    windMax: winds.length ? Math.max(...winds) : null,
    pop: pops.length ? Math.max(...pops) : null,
    source: "short",
  };
}

/** 지금부터 오늘 자정까지의 강수확률·바람·비 시작 시각 */
export function restOfToday(nowParts: { ymd: Ymd; hour: number }, grid: Grid, current: { cond: Cond; wind: number | null }): RestOfToday {
  const pops: number[] = [];
  const winds: number[] = current.wind != null ? [current.wind] : [];
  let maxW = current.wind;
  let maxAt: string | null = current.wind != null ? "지금" : null;
  let wetFrom: string | null = WET_CONDS.has(current.cond) ? "지금" : null;
  const day = grid.get(nowParts.ymd);
  for (const [time, v] of [...(day ?? new Map<string, Record<string, string>>())].sort(([a], [b]) => a.localeCompare(b))) {
    const hh = Number(time.slice(0, 2));
    if (hh < nowParts.hour) continue;
    const p = num(v.POP);
    if (p !== null) pops.push(p);
    const w = num(v.WSD);
    if (w !== null) {
      winds.push(w);
      if (maxW == null || w > maxW) {
        maxW = w;
        maxAt = hh === nowParts.hour ? "지금" : `${hh}시`;
      }
    }
    if (!wetFrom && (num(v.PTY) ?? 0) > 0) wetFrom = hh === nowParts.hour ? "지금" : `${hh}시`;
  }
  return { pop: pops.length ? Math.max(...pops) : null, windMax: winds.length ? Math.max(...winds) : null, windMaxAt: maxAt, wetFrom };
}
const WET_CONDS = new Set<Cond>(["rain", "sleet", "snow", "shower"]);

/** 지금 시각 이후 3시간 간격 예보(오늘~모레) */
export function timelineSlots(nowParts: { ymd: Ymd; hour: number }, grid: Grid): TimelineSlot[] {
  const out: TimelineSlot[] = [];
  for (let i = 0; i < 3; i++) {
    const date = addDays(nowParts.ymd, i);
    const day = grid.get(date);
    if (!day) continue;
    for (let h = 0; h < 24; h += 3) {
      if (i === 0 && h + 3 <= nowParts.hour) continue;
      const v = day.get(`${pad(h)}00`);
      if (!v) continue;
      out.push({ at: `${date} ${pad(h)}:00`, cond: condFrom(num(v.SKY), num(v.PTY)), temp: num(v.TMP), wind: num(v.WSD), pop: num(v.POP) });
    }
  }
  return out;
}

/** 시간대 줄에 보여 줄 범위: 지금부터 24시간 */
export const HOURLY_SPAN_H = 24;

/** 시간대 이름: 다음 날 0시는 "내일 0시"로 날짜가 바뀐 걸 알린다 */
export function slotLabel(realH: number, nextDay: boolean): string {
  return nextDay && realH === 0 ? "내일 0시" : `${realH}시`;
}

/** 지금 + 이후 24시간 안의 3시간 간격(최대 8칸, 예보가 있는 칸만) */
export function hourlySlots(nowParts: { ymd: Ymd; hour: number }, grid: Grid, current: { temp: number | null; cond: Cond; wind: number | null }): HourSlot[] {
  const slots: HourSlot[] = [
    { label: "지금", at: `${nowParts.ymd} ${pad(nowParts.hour)}:00`, ...current },
  ];
  for (let h = nowParts.hour + 1; h <= nowParts.hour + HOURLY_SPAN_H; h++) {
    const realH = h % 24;
    const dayIdx = Math.floor(h / 24);
    const date = addDays(nowParts.ymd, dayIdx);
    if (realH % 3 === 0) {
      const v = grid.get(date)?.get(`${pad(realH)}00`);
      if (v) {
        slots.push({
          label: slotLabel(realH, dayIdx > 0),
          at: `${date} ${pad(realH)}:00`,
          cond: condFrom(num(v.SKY), num(v.PTY)),
          temp: num(v.TMP),
          wind: num(v.WSD),
        });
      }
    }
  }
  return slots;
}

export interface KmaRaw {
  ncst: KmaItem[];
  vilage: KmaItem[];
  /** 오늘 02시 발표(오늘 칸 보충용, 없으면 생략) */
  vilageEarly?: KmaItem[];
  midLand: Record<string, unknown> | null;
  midTa: Record<string, unknown> | null;
  bases: { ncst: string; vilage: string; mid: string };
}

export async function fetchKma(
  key: string,
  nx: number,
  ny: number,
  taRegId: string,
  now: Date = new Date(),
): Promise<KmaRaw> {
  const st = kma.short_term;
  const mt = kma.mid_term;
  const nb = ncstBase(now);
  const vb = vilageBase(now);
  const mb = midTmFc(now);
  const eb = earlyVilageBase(now);
  const grid = { nx: String(nx), ny: String(ny) };

  const [ncst, vilage, midLand, midTa, vilageEarly] = await Promise.all([
    call(st.base_url, st.operations.ncst, { base_date: compact(nb.date), base_time: nb.time, ...grid }, key),
    call(st.base_url, st.operations.vilage, { base_date: compact(vb.date), base_time: vb.time, ...grid }, key),
    call(mt.base_url, mt.operations.land, { regId: mt.land_reg_id, tmFc: mb.tmFc }, key).catch(() => []),
    call(mt.base_url, mt.operations.ta, { regId: taRegId, tmFc: mb.tmFc }, key).catch(() => []),
    eb ? call(st.base_url, st.operations.vilage, { base_date: compact(eb.date), base_time: eb.time, ...grid }, key).catch(() => []) : Promise.resolve([]),
  ]);
  return {
    ncst: ncst as unknown as KmaItem[],
    vilage: vilage as unknown as KmaItem[],
    vilageEarly: vilageEarly as unknown as KmaItem[],
    midLand: (midLand[0] as Record<string, unknown>) ?? null,
    midTa: (midTa[0] as Record<string, unknown>) ?? null,
    bases: {
      ncst: `${nb.date} ${nb.time.slice(0, 2)}:00`,
      vilage: `${vb.date} ${vb.time.slice(0, 2)}:00`,
      mid: `${mb.date} 18:00`,
    },
  };
}

export function midDay(date: Ymd, tmFcDate: Ymd, land: Record<string, unknown> | null, ta: Record<string, unknown> | null): DaySummary {
  const n = diffDays(date, tmFcDate);
  const get = (o: Record<string, unknown> | null, k: string) => (o && o[k] !== undefined && o[k] !== null ? String(o[k]) : undefined);
  const wf = get(land, `wf${n}Pm`) ?? get(land, `wf${n}`) ?? get(land, `wf${n}Am`);
  const pops = [get(land, `rnSt${n}Am`), get(land, `rnSt${n}Pm`), get(land, `rnSt${n}`)].map(num).filter((x): x is number => x !== null);
  const tmax = num(get(ta, `taMax${n}`));
  const tmin = num(get(ta, `taMin${n}`));
  const has = wf !== undefined || tmax !== null;
  return {
    date,
    cond: condFromText(wf),
    tmax,
    tmin,
    windMax: null,
    pop: pops.length ? Math.max(...pops) : null,
    source: has ? "mid" : "none",
  };
}
