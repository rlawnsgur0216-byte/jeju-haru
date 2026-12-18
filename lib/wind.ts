// 풍속(m/s)을 사람이 느끼는 정도로 풀어 쓴다. 기준표는 data/wind-scale.json(보퍼트 풍력계급 + 기상청 특보 기준).
import { z } from "zod";
import raw from "@/data/wind-scale.json";

const Schema = z.object({
  levels: z.array(z.object({ min: z.number(), beaufort: z.string(), feel: z.string() })).min(1),
  warning_thresholds: z.object({
    advisory: z.object({ wind: z.number(), label: z.string(), note: z.string() }),
    warning: z.object({ wind: z.number(), label: z.string(), note: z.string() }),
  }),
  impact_note: z.string(),
  sources: z.array(z.object({ name: z.string(), url: z.string() })),
  last_verified: z.string(),
  verified: z.boolean(),
});
export const windScale = Schema.parse(raw);

export interface WindFeel {
  /** "모자가 날아갈 수 있는 정도예요" 같은 한 줄 */
  feel: string;
  beaufort: string;
  /** 기상청 강풍 특보 기준에 닿는지(육상 평균풍속 기준) */
  level: "warning" | "advisory" | null;
  /** 특보 기준에 닿을 때만: "강풍주의보 기준(14m/s)을 넘는 바람이에요. 비행기·배가 …" */
  impact: string | null;
}

/** 풍속 숫자 표시: 기상청 풍속 단위(0.1m/s) 그대로 소수 한 자리로 통일("2.5", "5.0"). 홈·주간·물어보기·검색이 모두 이것만 쓴다 */
export function fmtWind(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  return (Math.round(ms * 10) / 10).toFixed(1);
}

/** "2.5m/s" (없으면 null) */
export function windText(ms: number | null | undefined): string | null {
  const f = fmtWind(ms);
  return f == null ? null : `${f}m/s`;
}

/** 기준을 글자로 밝힌 풍속: "지금 2.5m/s · 오늘 남은 시간 최대 4.8m/s" */
export function windBasisText(now: number | null | undefined, restMax: number | null | undefined, maxAt?: string | null): string | null {
  const at = maxAt && maxAt !== "지금" ? `(${maxAt} 무렵)` : "";
  const parts = [windText(now) && `지금 ${windText(now)}`, windText(restMax) && `오늘 남은 시간 최대 ${windText(restMax)}${at}`].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** 화면·답변용 바람 설명. 보여 주는 숫자(소수 한 자리)로 문구를 골라, 같은 숫자면 어디서나 같은 문구가 나온다.
 *  모든 화면과 물어보기는 이 함수만 쓴다. */
export function describeWind(ms: number | null | undefined): (WindFeel & { ms: number; text: string }) | null {
  const f = fmtWind(ms);
  if (f == null) return null;
  const shown = Number(f);
  return { ...windFeel(shown)!, ms: shown, text: `${f}m/s` };
}

/** 내부용: 숫자 그대로 문구를 고른다(화면에는 describeWind를 쓴다) */
export function windFeel(ms: number | null | undefined): WindFeel | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  const lv = [...windScale.levels].reverse().find((l) => ms >= l.min) ?? windScale.levels[0];
  const { advisory, warning } = windScale.warning_thresholds;
  const level = ms >= warning.wind ? "warning" : ms >= advisory.wind ? "advisory" : null;
  const t = level === "warning" ? warning : level === "advisory" ? advisory : null;
  return {
    feel: lv.feel,
    beaufort: lv.beaufort,
    level,
    impact: t ? `${t.label} 기준(평균 ${t.wind}m/s)에 닿는 바람이에요. ${windScale.impact_note}` : null,
  };
}
