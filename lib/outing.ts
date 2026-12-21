// 이번 주 나들이: 기상청 예보(하늘·강수확률·최대 풍속)만으로 날짜를 비교한다.
// 비·강풍 날은 "피할 날"이 아니라 "실내 추천 날"로 안내한다.
// 기준은 오늘 화면과 같다(10m/s 이상 바람 강함, 14m/s 이상 강풍주의보 기준).
import { COND_LABEL, WIND_STRONG, WIND_WARN, type Cond, type DaySummary } from "@/lib/weather/types";
import { windText } from "./wind";

const WET = new Set(["rain", "sleet", "snow", "shower"]);

export interface OutingDay {
  date: string;
  score: number;
  /** 실내 일정을 추천하는 날(비·눈 또는 강수확률 60% 이상, 바람 10m/s 이상) */
  indoor: boolean;
  /** 실내를 추천하는 까닭: 비(wet)인지 바람(wind)인지. 둘 다면 wet */
  indoorWhy: "wet" | "wind" | null;
  reasons: string[];
  /** 6일째부터처럼 풍속 예보가 없는 날 */
  noWind: boolean;
}

export function rateDay(d: DaySummary & { wetFrom?: string | null; basis?: "rest" | "day" }): OutingDay | null {
  if (d.source === "none" || d.cond === "unknown") return null;
  const reasons: string[] = [];
  let score = 100;
  let indoor = false;
  let indoorWhy: OutingDay["indoorWhy"] = null;
  const wet = WET.has(d.cond) || !!d.wetFrom;
  const pop = d.pop;
  // 오늘은 "지금 하늘 + 남은 시간" 기준(홈 화면과 같은 말)
  const condLabel = d.basis === "rest" ? `지금 ${COND_LABEL[d.cond]}${d.wetFrom && d.wetFrom !== "지금" ? `, ${d.wetFrom}부터 비` : ""}` : COND_LABEL[d.cond];
  if (wet || (pop != null && pop >= 60)) {
    indoor = true;
    indoorWhy = "wet";
    score -= 60;
    reasons.push(condLabel);
    if (pop != null) reasons.push(`강수 ${pop}%`);
  } else {
    if (pop != null && pop >= 30) score -= Math.round((pop - 20) / 2); // 30% → -5, 50% → -15
    if (d.cond === "cloudy") score -= 10;
    else if (d.cond === "mostly-cloudy") score -= 5;
    reasons.push(condLabel);
    if (pop != null) reasons.push(`강수 ${pop}%`);
  }
  if (d.windMax == null) {
    score -= 15; // 6일째부터처럼 풍속을 모르는 날은 바람을 아는 무난한 날보다 뒤로
  } else {
    const w = windText(d.windMax);
    if (d.windMax >= WIND_WARN) {
      indoor = true;
      indoorWhy ??= "wind";
      score -= 60;
    } else if (d.windMax >= WIND_STRONG) {
      indoor = true;
      indoorWhy ??= "wind";
      score -= 35;
    } else score -= Math.max(0, Math.round(d.windMax) - 4) * 3;
    reasons.push(`바람 ${w}`);
  }
  return { date: d.date, score, indoor, indoorWhy, reasons, noWind: d.windMax == null };
}

/** today 이후(오늘 포함) 날짜만 비교. 가장 좋은 날 하나와 실내 추천 날(최대 4개, 날짜순). */
export function pickOuting(days: (DaySummary & { wetFrom?: string | null })[], today: string): { best: OutingDay | null; indoor: OutingDay[]; rated: number } {
  const rated = days.filter((d) => d.date >= today).map(rateDay).filter((x): x is OutingDay => x !== null);
  const ok = rated.filter((r) => !r.indoor).sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
  const indoor = rated.filter((r) => r.indoor).sort((a, b) => a.score - b.score || a.date.localeCompare(b.date)).slice(0, 4).sort((a, b) => a.date.localeCompare(b.date));
  return { best: ok[0] ?? null, indoor, rated: rated.length };
}

/** 실내 추천 날에 붙이는 짧은 제안 */
export function indoorTip(why: OutingDay["indoorWhy"]): string {
  return why === "wind" ? "바람이 강해 오름·해안 대신 카페·박물관 같은 실내나 숲길" : "카페·박물관·미술관 같은 실내 일정";
}

// ===== 오늘 가기 좋은 곳: 오늘 날씨·바람·특보로 야외/실내를 고른다 =====

export type PlanMode = "outdoor" | "indoor";

export interface TodayPlan {
  mode: PlanMode;
  /** 한 줄 제목: "야외 추천" / "실내 추천" */
  title: string;
  /** 근거: "맑음 · 강수 10% · 바람 5m/s" 또는 "호우주의보 발효 중" */
  reason: string;
  /** 무엇을 하면 좋은지 */
  tip: string;
  /** 풍랑특보가 있을 때 섬 배편 주의 */
  seaNote: string | null;
}

/** 하루 보기(dayView)로 오늘 추천을 만든다: 홈·물어보기가 같은 값으로 판단하게 */
export function planFromView(v: { cond: Cond; isToday: boolean; pop: number | null; windMax: number | null; wetFrom: string | null }, warnings: { name: string; kind: string }[]): TodayPlan {
  return planToday({ cond: v.cond, nowCond: v.isToday ? v.cond : undefined, pop: v.pop, windMax: v.windMax, wetFrom: v.wetFrom, warnings });
}

/** 육상 일정에 영향을 주는 특보(이게 있으면 실내 추천) */
const LAND_WARN = /강풍|호우|대설|태풍|한파/;

export function planToday(input: { cond: Cond; nowCond?: Cond; pop: number | null; windMax: number | null; wetFrom?: string | null; warnings: { name: string; kind: string }[] }): TodayPlan {
  const { cond, nowCond, pop, windMax, wetFrom, warnings } = input;
  const land = warnings.filter((w) => LAND_WARN.test(w.kind + w.name)).map((w) => w.name);
  const sea = warnings.some((w) => /풍랑|태풍/.test(w.kind + w.name));
  const seaNote = sea ? "풍랑특보 중이라 우도·가파도 같은 섬 배편은 통제될 수 있어요." : null;
  const wet = WET.has(cond) || (nowCond != null && WET.has(nowCond)) || !!wetFrom || (pop != null && pop >= 60);
  const wind = windText(windMax);
  // 근거 글: 날씨 카드의 "지금"과 헷갈리지 않게 지금 하늘 + 남은 오늘의 최댓값으로 적는다
  const parts = [
    nowCond ? `지금 ${COND_LABEL[nowCond]}` : COND_LABEL[cond],
    wetFrom && wetFrom !== "지금" ? `${wetFrom}부터 비 예보` : null,
    pop != null ? `${nowCond ? "오늘 " : ""}강수확률 최대 ${pop}%` : null,
    wind != null ? `바람 최대 ${wind}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  if (land.length) return { mode: "indoor", title: "실내 추천", reason: `${land.join(", ")} 발효 중`, tip: "야외 일정은 짧게 하고 카페·박물관 같은 실내에서 보내기 좋은 날이에요.", seaNote };
  if (wet) return { mode: "indoor", title: "실내 추천", reason: parts, tip: "비 소식이 있어 카페·박물관·미술관 같은 실내 일정을 추천해요.", seaNote };
  if (windMax != null && windMax >= WIND_STRONG) return { mode: "indoor", title: "실내 추천", reason: parts, tip: "바람이 강해 오름·해안은 피하고 실내나 바람이 덜한 숲길을 추천해요.", seaNote };
  if (windMax != null && windMax >= 7) return { mode: "outdoor", title: "야외 추천", reason: parts, tip: "나들이하기 괜찮아요. 오름 정상은 바람이 셀 수 있어 낮은 오름이나 숲길이 좋아요.", seaNote };
  return { mode: "outdoor", title: "야외 추천", reason: parts, tip: "오름·해안 산책하기 좋은 날이에요.", seaNote };
}
