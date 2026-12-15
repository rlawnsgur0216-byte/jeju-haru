import { z } from "zod";
import rawMarkets from "@/data/markets.json";
import { parseYmd, daysInMonth, makeYmd, type Ymd } from "./date";

const MarketSchema = z.object({
  id: z.string(),
  name: z.string(),
  filter_label: z.string(),
  city: z.enum(["jeju-si", "seogwipo-si"]),
  area: z.string(),
  days: z.array(z.number().int().min(0).max(9)).min(1),
  source_url: z.string().nullable(),
  source_name: z.string(),
  last_verified: z.string(),
  verified: z.boolean(),
  note: z.string().optional(),
});

export const MarketFileSchema = z.object({
  schema_version: z.number(),
  global_notes: z.object({ holiday: z.string(), day31: z.string() }),
  markets: z.array(MarketSchema),
});

export type Market = z.infer<typeof MarketSchema>;
export type MarketFile = z.infer<typeof MarketFileSchema>;

export const marketData: MarketFile = MarketFileSchema.parse(rawMarkets);

export interface MarketOpen {
  market: Market;
  /** 31일처럼 공식 확인이 안 된 경우 true */
  uncertain: boolean;
}

/** "1일·6일장", "5일·10일장" */
export function daysLabel(m: Market): string {
  return m.days.map((d) => `${d === 0 ? 10 : d}일`).join("·") + "장";
}

/** 그 날 장이 서는지: 날짜의 끝자리로 판단. 31일은 끝자리 1이지만 확인 필요로 표시. */
export function opensOn(m: Market, date: Ymd): MarketOpen | null {
  const { day } = parseYmd(date);
  const digit = day % 10;
  if (!m.days.includes(digit)) return null;
  return { market: m, uncertain: day === 31 };
}

export function marketsOn(date: Ymd, file: MarketFile = marketData, filterId?: string): MarketOpen[] {
  return file.markets
    .filter((m) => !filterId || m.id === filterId)
    .map((m) => opensOn(m, date))
    .filter((x): x is MarketOpen => x !== null);
}

/** 한 달 동안 날짜별 열리는 장 */
export function monthMarkets(year: number, month: number, file: MarketFile = marketData, filterId?: string) {
  const out: Record<Ymd, MarketOpen[]> = {};
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const ymd = makeYmd(year, month, d);
    out[ymd] = marketsOn(ymd, file, filterId);
  }
  return out;
}

/** 오늘 이후 가장 가까운 장날들 */
export function upcomingDates(m: Market, from: Ymd, count = 4): Ymd[] {
  const out: Ymd[] = [];
  const { year, month, day } = parseYmd(from);
  for (let i = 0; out.length < count && i < 62; i++) {
    const ymd = makeYmd(year, month, day + i);
    if (opensOn(m, ymd)) out.push(ymd);
  }
  return out;
}

export function marketById(id: string, file: MarketFile = marketData) {
  return file.markets.find((m) => m.id === id) ?? null;
}
