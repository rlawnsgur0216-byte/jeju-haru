// 이번 주 나들이 좋은 날: 기상청 예보(하늘·강수확률·최대 풍속)만으로 날짜를 비교한다.
// 기준은 오늘 화면과 같다(10m/s 이상 바람 강함, 14m/s 이상 강풍주의보 기준).
import { COND_LABEL, WIND_STRONG, WIND_WARN, type DaySummary } from "@/lib/weather/types";

const WET = new Set(["rain", "sleet", "snow", "shower"]);

export interface OutingDay {
  date: string;
  score: number;
  /** 피하는 게 좋은 날(비·눈 또는 강수확률 60% 이상, 바람 10m/s 이상) */
  avoid: boolean;
  reasons: string[];
  /** 6일째부터처럼 풍속 예보가 없는 날 */
  noWind: boolean;
}

export function rateDay(d: DaySummary): OutingDay | null {
  if (d.source === "none" || d.cond === "unknown") return null;
  const reasons: string[] = [];
  let score = 100;
  let avoid = false;
  const wet = WET.has(d.cond);
  const pop = d.pop;
  if (wet || (pop != null && pop >= 60)) {
    avoid = true;
    score -= 60;
    reasons.push(COND_LABEL[d.cond]);
    if (pop != null) reasons.push(`강수 ${pop}%`);
  } else {
    if (pop != null && pop >= 30) score -= Math.round((pop - 20) / 2); // 30% → -5, 50% → -15
    if (d.cond === "cloudy") score -= 10;
    else if (d.cond === "mostly-cloudy") score -= 5;
    reasons.push(COND_LABEL[d.cond]);
    if (pop != null) reasons.push(`강수 ${pop}%`);
  }
  if (d.windMax == null) {
    score -= 15; // 6일째부터처럼 풍속을 모르는 날은 바람을 아는 무난한 날보다 뒤로
  } else {
    const w = Math.round(d.windMax);
    if (d.windMax >= WIND_WARN) {
      avoid = true;
      score -= 60;
    } else if (d.windMax >= WIND_STRONG) {
      avoid = true;
      score -= 35;
    } else score -= Math.max(0, w - 4) * 3;
    reasons.push(`바람 ${w}m/s`);
  }
  return { date: d.date, score, avoid, reasons, noWind: d.windMax == null };
}

/** today 이후(오늘 포함) 날짜만 비교. 가장 좋은 날 하나와 피할 날(최대 4개, 날짜순). */
export function pickOuting(days: DaySummary[], today: string): { best: OutingDay | null; avoid: OutingDay[]; rated: number } {
  const rated = days.filter((d) => d.date >= today).map(rateDay).filter((x): x is OutingDay => x !== null);
  const ok = rated.filter((r) => !r.avoid).sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
  const avoid = rated.filter((r) => r.avoid).sort((a, b) => a.score - b.score || a.date.localeCompare(b.date)).slice(0, 4).sort((a, b) => a.date.localeCompare(b.date));
  return { best: ok[0] ?? null, avoid, rated: rated.length };
}
