import { Sun, CloudSun, Cloud, CloudRain, CloudSnow, CloudDrizzle, CloudHail, CircleHelp } from "lucide-react";
import { COND_LABEL, type Cond } from "@/lib/weather/types";

const MAP = {
  clear: Sun,
  "mostly-cloudy": CloudSun,
  cloudy: Cloud,
  rain: CloudRain,
  sleet: CloudHail,
  snow: CloudSnow,
  shower: CloudDrizzle,
  unknown: CircleHelp,
} as const;

export function WeatherIcon({ cond, size = 22, className = "", decorative = false }: { cond: Cond; size?: number; className?: string; decorative?: boolean }) {
  const I = MAP[cond];
  return <I size={size} strokeWidth={1.75} className={className} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : COND_LABEL[cond]} role={decorative ? undefined : "img"} />;
}
