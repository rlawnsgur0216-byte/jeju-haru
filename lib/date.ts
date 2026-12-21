// 모든 날짜 계산은 Asia/Seoul(KST, UTC+9, 서머타임 없음) 기준.
// 날짜는 "YYYY-MM-DD" 문자열(Ymd)로 주고받아 시간대 실수를 막는다.

export type Ymd = string;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export interface KstParts {
  ymd: Ymd;
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  dow: number; // 0=일
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 실제 시각(Date) → KST 기준 연월일·시분 */
export function kst(date: Date = new Date()): KstParts {
  const d = new Date(date.getTime() + KST_OFFSET_MS);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return {
    ymd: `${year}-${pad(month)}-${pad(day)}`,
    year,
    month,
    day,
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    dow: d.getUTCDay(),
  };
}

export function parseYmd(ymd: Ymd): { year: number; month: number; day: number } {
  const [year, month, day] = ymd.split("-").map(Number);
  return { year, month, day };
}

/** 주소·AI 도구 등 밖에서 들어온 날짜 글자를 검사한다. "YYYY-MM-DD" 모양이면서 달력에 실제로 있는 날(2026-02-30·13월 등은 아님)만 돌려주고, 아니면 null. */
/** 달력에 있는 YYYY-MM-DD면 그대로, 아니면 null. 연도는 기본 2000~2100(입도일처럼 더 이른 날이 필요하면 minYear로 넓힌다) */
export function toValidYmd(v: unknown, minYear = 2000, maxYear = 2100): Ymd | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const { year, month, day } = parseYmd(v);
  if (year < minYear || year > maxYear) return null;
  return makeYmd(year, month, day) === v ? v : null;
}

export function makeYmd(year: number, month: number, day: number): Ymd {
  const d = new Date(Date.UTC(year, month - 1, day));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(ymd: Ymd, n: number): Ymd {
  const { year, month, day } = parseYmd(ymd);
  return makeYmd(year, month, day + n);
}

export function dayOfWeek(ymd: Ymd): number {
  const { year, month, day } = parseYmd(ymd);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function diffDays(a: Ymd, b: Ymd): number {
  const pa = parseYmd(a);
  const pb = parseYmd(b);
  return Math.round(
    (Date.UTC(pa.year, pa.month - 1, pa.day) - Date.UTC(pb.year, pb.month - 1, pb.day)) / 86400000,
  );
}

/** 시작일부터 n일 목록 (월말·연말을 자연스럽게 넘어간다) */
export function range(start: Ymd, n: number): Ymd[] {
  return Array.from({ length: n }, (_, i) => addDays(start, i));
}

/** "12월 16일 수요일" */
export function formatLong(ymd: Ymd): string {
  const { month, day } = parseYmd(ymd);
  return `${month}월 ${day}일 ${WEEKDAYS[dayOfWeek(ymd)]}요일`;
}

/** "12월 16일" */
export function formatMonthDay(ymd: Ymd): string {
  const { month, day } = parseYmd(ymd);
  return `${month}월 ${day}일`;
}

/** "12월 16일 – 22일" 또는 월이 바뀌면 "12월 29일 – 1월 4일" */
export function formatRange(start: Ymd, end: Ymd): string {
  const a = parseYmd(start);
  const b = parseYmd(end);
  if (a.month === b.month) return `${a.month}월 ${a.day}일 – ${b.day}일`;
  return `${a.month}월 ${a.day}일 – ${b.month}월 ${b.day}일`;
}

/** "오전 10:24" */
export function formatClock(hour: number, minute: number): string {
  const ampm = hour < 12 ? "오전" : "오후";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${ampm} ${h12}:${pad(minute)}`;
}

/** 달력용: 일요일 시작 주 단위 격자(앞뒤 달 날짜 포함) */
export function monthGrid(year: number, month: number): { ymd: Ymd; inMonth: boolean }[][] {
  const first = makeYmd(year, month, 1);
  const start = addDays(first, -dayOfWeek(first));
  const total = daysInMonth(year, month);
  const last = makeYmd(year, month, total);
  const end = addDays(last, 6 - dayOfWeek(last));
  const weeks: { ymd: Ymd; inMonth: boolean }[][] = [];
  let cur = start;
  while (diffDays(end, cur) >= 0) {
    const week = range(cur, 7).map((ymd) => ({ ymd, inMonth: parseYmd(ymd).month === month }));
    weeks.push(week);
    cur = addDays(cur, 7);
  }
  return weeks;
}

/** 오늘이 든 주의 일요일부터 weeks주(기본 5주) 달력. 넘기기 없이 다음 달 초까지 한 판에 보인다.
 *  past: 오늘 전 날, monthStart: 그달 1일이거나 맨 첫 칸(달 이름을 붙일 칸) */
export function rollingGrid(today: Ymd, weeks = 5): { ymd: Ymd; past: boolean; monthStart: boolean }[][] {
  const start = addDays(today, -dayOfWeek(today));
  return Array.from({ length: weeks }, (_, w) =>
    range(addDays(start, w * 7), 7).map((ymd, i) => ({ ymd, past: ymd < today, monthStart: parseYmd(ymd).day === 1 || (w === 0 && i === 0) })),
  );
}

export function shiftMonth(year: number, month: number, delta: number) {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}
