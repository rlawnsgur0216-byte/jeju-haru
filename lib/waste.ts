import { z } from "zod";
import rawRules from "@/data/waste-rules.json";
import { dayOfWeek, addDays, diffDays, kst, toValidYmd, type Ymd } from "./date";

/** 규칙의 날짜 칸은 달력에 있는 날짜(YYYY-MM-DD)여야 한다. 틀리면 앱을 만들 때(테스트·빌드) 바로 멈춘다 */
const DateText = z.string().refine((v) => toValidYmd(v) === v, { message: "YYYY-MM-DD 모양의 실제 날짜여야 해요" });

const ItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  chip: z.string(),
  badge: z.string().nullable(),
  /** false면 오늘 화면 요약 칩에서는 빼고 상세·Agent에서만 안내 */
  home: z.boolean().optional(),
});

const RuleSchema = z.object({
  id: z.string(),
  name: z.string(),
  regions: z.array(z.string()),
  /** 이 규칙을 쓰기 시작하는 날(effectiveFrom). 이 날부터 이 규칙, 그 전날까지는 이전 규칙 */
  effective_from: DateText,
  schedule: z.record(z.string(), z.union([z.literal("daily"), z.array(z.number().int().min(0).max(6))])),
  hours: z.object({ start: z.string(), end_next_day: z.string(), note: z.string() }),
  exceptions: z.string(),
  pending_change: z.string().optional(),
  region_note: z.string().optional(),
  /** 규칙 전체는 확인됐지만 공식 자료로 요일을 확인하지 못한 품목 */
  unverified_items: z.array(z.object({ id: z.string(), note: z.string() })).optional(),
  source_url: z.string().nullable(),
  source_name: z.string(),
  /** 공식 안내와 마지막으로 맞춰 본 날(verifiedAt) */
  last_verified: DateText,
  verified: z.boolean(),
});

export const WasteFileSchema = z.object({
  schema_version: z.number(),
  items: z.array(ItemSchema),
  rules: z.array(RuleSchema),
});

export type WasteFile = z.infer<typeof WasteFileSchema>;
export type WasteRule = z.infer<typeof RuleSchema>;
export type WasteItem = z.infer<typeof ItemSchema>;
export type Region = "jeju-si" | "seogwipo-si";

export const wasteData: WasteFile = WasteFileSchema.parse(rawRules);

/** 그 날짜에 효력이 있는 규칙: effective_from이 날짜 이전인 것 중 가장 최근 */
export function ruleFor(date: Ymd, region: Region, file: WasteFile = wasteData): WasteRule | null {
  const candidates = file.rules
    .filter((r) => r.regions.includes(region) && r.effective_from <= date)
    .sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1));
  return candidates[0] ?? null;
}

export interface WasteDay {
  date: Ymd;
  allowed: WasteItem[];
  notAllowed: WasteItem[];
  /** 같은 chip 이름은 하나로 합친 표시용 목록 */
  allowedChips: string[];
  /** 오늘 화면용(home:false 품목 제외), 요일별 품목이 앞에 온다 */
  homeAllowedChips: string[];
  notAllowedChips: string[];
  /** 요일을 공식 확인하지 못한 품목의 칩 이름(규칙 verified와 별개) */
  unverifiedChips: string[];
  /** 주간 보드용 글자 타일(플·종·비·불) — 요일별로 달라지는 품목만 */
  badges: string[];
  rule: WasteRule | null;
}

const uniq = (arr: string[]) => [...new Set(arr)];

export function wasteForDate(date: Ymd, region: Region = "jeju-si", file: WasteFile = wasteData): WasteDay {
  const rule = ruleFor(date, region, file);
  if (!rule) {
    return { date, allowed: [], notAllowed: [], allowedChips: [], homeAllowedChips: [], notAllowedChips: [], unverifiedChips: [], badges: [], rule: null };
  }
  const dow = dayOfWeek(date);
  const allowed: WasteItem[] = [];
  const notAllowed: WasteItem[] = [];
  for (const item of file.items) {
    const s = rule.schedule[item.id];
    if (s === undefined) continue;
    if (s === "daily" || s.includes(dow)) allowed.push(item);
    else notAllowed.push(item);
  }
  return {
    date,
    allowed,
    notAllowed,
    allowedChips: uniq(allowed.map((i) => i.chip)),
    homeAllowedChips: uniq([
      ...allowed.filter((i) => i.home !== false && rule.schedule[i.id] !== "daily").map((i) => i.chip),
      ...allowed.filter((i) => i.home !== false && rule.schedule[i.id] === "daily").map((i) => i.chip).reverse(),
    ]),
    notAllowedChips: uniq(notAllowed.map((i) => i.chip)),
    unverifiedChips: uniq((rule.unverified_items ?? []).map((u) => file.items.find((i) => i.id === u.id)?.chip).filter((c): c is string => !!c)),
    badges: uniq(allowed.filter((i) => i.badge && rule.schedule[i.id] !== "daily").map((i) => i.badge!)),
    rule,
  };
}

/**
 * 지금 시각 기준으로 "배출 기준일"과 상태.
 * 클린하우스는 오후 3시 ~ 다음 날 오전 4시. 자정~4시는 전날 요일 규칙.
 */
export function disposalNow(now: Date = new Date()) {
  const k = kst(now);
  if (k.hour < 4) return { date: addDays(k.ymd, -1), status: "open-overnight" as const, today: k.ymd };
  if (k.hour < 15) return { date: k.ymd, status: "before-open" as const, today: k.ymd };
  return { date: k.ymd, status: "open" as const, today: k.ymd };
}

/**
 * 홈 "오늘 배출" 카드용: 밤 12시 정각에 날짜가 바뀐다(2026-12-21 사용자 결정, "어제 요일 기준" 문구가 헷갈려서).
 * 문구는 날짜를 그대로 쓴다: "21일 오후 3시부터 22일 오전 4시까지 배출 가능".
 * 자정~오전 4시에는 전날 품목도 아직 낼 수 있어서 그 사실을 날짜와 함께 한 줄로 따로 알린다(overnight).
 */
export function disposalWindow(now: Date = new Date()) {
  const k = kst(now);
  const day = (ymd: Ymd) => `${Number(ymd.slice(8, 10))}일`;
  const prev = addDays(k.ymd, -1);
  return {
    date: k.ymd,
    text: `${day(k.ymd)} 오후 3시부터 ${day(addDays(k.ymd, 1))} 오전 4시까지 배출 가능`,
    overnight: k.hour < 4 ? { date: prev, label: `${day(prev)} 품목` } : null,
  };
}

/** 확인일이 이만큼(일) 지나면 배출 카드에 "마지막 확인 N일 전 · 공식 안내 확인"을 보여 준다 */
export const VERIFY_STALE_DAYS = 14;

/** 규칙을 마지막으로 확인한 뒤 지난 날 수. VERIFY_STALE_DAYS 이상이면 stale */
export function verifyAge(rule: Pick<WasteRule, "last_verified">, today: Ymd): { days: number; stale: boolean } {
  const days = Math.max(0, diffDays(today, rule.last_verified));
  return { days, stale: days >= VERIFY_STALE_DAYS };
}

/** 품목별 배출 요일("월·수·금·일" 또는 "매일"). AI가 다른 요일을 지어내지 않게 도구 결과에 그대로 넣는다 */
export function itemDays(rule: WasteRule, file: WasteFile = wasteData): Record<string, string> {
  const names = ["일", "월", "화", "수", "목", "금", "토"];
  const out: Record<string, string> = {};
  for (const item of file.items) {
    const s = rule.schedule[item.id];
    if (s === undefined) continue;
    out[item.label] = s === "daily" ? "매일" : [1, 2, 3, 4, 5, 6, 0].filter((d) => s.includes(d)).map((d) => names[d]).join("·");
  }
  return out;
}

export function itemById(id: string, file: WasteFile = wasteData) {
  return file.items.find((i) => i.id === id) ?? null;
}

/** 특정 품목을 다음에 낼 수 있는 날(오늘 포함, 최대 7일 안) */
export function nextDayFor(itemId: string, from: Ymd, region: Region = "jeju-si", file: WasteFile = wasteData): Ymd | null {
  for (let i = 0; i < 8; i++) {
    const d = addDays(from, i);
    if (wasteForDate(d, region, file).allowed.some((it) => it.id === itemId)) return d;
  }
  return null;
}
