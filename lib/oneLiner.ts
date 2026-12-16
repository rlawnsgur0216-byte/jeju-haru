// "오늘의 한 줄": 날씨 자료만으로 규칙에 따라 만든 한 문장. (AI 호출 없이 매번 같은 결과)
import { WIND_STRONG, WIND_WARN, type WeatherPayload } from "./weather/types";

const WET = new Set(["rain", "sleet", "snow", "shower"]);

/** warnings: 지금 제주에 발효 중인 특보 이름(예: "강풍주의보"). 있으면 맨 앞에 쓴다. */
export function oneLiner(w: WeatherPayload, warnings: string[] = []): { text: string; windAlert: "warn" | "strong" | null } {
  const slots = w.hourly.filter((s) => s.wind !== null);
  const maxWind = Math.max(w.daily[0]?.windMax ?? 0, ...slots.map((s) => s.wind ?? 0));
  const parts: string[] = [];
  if (warnings.length) parts.push(`${[...new Set(warnings)].join("·")}가 발효 중이에요.`);

  const wetSlot = w.hourly.find((s) => WET.has(s.cond));
  if (wetSlot) {
    parts.push(wetSlot.label === "지금" ? "지금 비나 눈이 올 수 있어요. 우산을 챙기세요." : `${wetSlot.label} 무렵 비나 눈 소식이 있어요. 우산을 챙기세요.`);
  } else if ((w.daily[0]?.pop ?? 0) >= 60) {
    parts.push(`강수확률이 ${w.daily[0].pop}%예요. 우산을 챙기는 게 좋아요.`);
  }

  let windAlert: "warn" | "strong" | null = null;
  if (maxWind >= WIND_WARN) {
    windAlert = "warn";
    parts.push(`바람이 아주 강할 수 있어요(최대 ${Math.round(maxWind)}m/s). 해안도로와 오름은 피하고 외출은 짧게 하세요.`);
  } else if (maxWind >= WIND_STRONG) {
    windAlert = "strong";
    const peak = slots.reduce((a, b) => ((b.wind ?? 0) > (a.wind ?? 0) ? b : a), slots[0]);
    const when = peak && peak.label !== "지금" ? `${peak.label} 무렵` : "지금";
    parts.push(`${when} 바람이 강해요(최대 ${Math.round(maxWind)}m/s). 해안도로는 피하는 게 좋아요.`);
  }

  const { tmax, tmin } = w.today;
  if (parts.length < 2 && tmax !== null && tmin !== null && tmax - tmin >= 8) {
    parts.push(`일교차가 ${Math.round(tmax - tmin)}도예요. 겉옷을 챙기세요.`);
  }
  if (parts.length === 0) parts.push("바람이 잔잔한 편이에요. 바깥 일정 잡기 괜찮은 날이에요.");

  return { text: parts.slice(0, 2).join(" "), windAlert };
}
