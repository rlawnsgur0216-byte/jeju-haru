// 휴대폰 알림(웹 푸시)으로 보낼 "하루 전" 알림 목록. 기기에서 관심 목록으로 만들어 서버에 맡기고,
// 서버는 매일 오전(vercel.json crons, 09시 KST 무렵) 오늘이 알릴 날(notify)인 것만 보낸다.
import { z } from "zod";
import { addDays, formatMonthDay, type Ymd } from "../date";
import type { Interest } from "../interests";
import { marketById, upcomingDates, marketData, type MarketFile } from "../markets";

/** 오일장은 다음 장날 몇 번까지 미리 맡길지(앱을 한 달쯤 안 열어도 이어지게) */
export const MARKET_AHEAD = 6;
export const REMINDER_MAX = 60;

export const reminderSchema = z.object({
  id: z.string().min(1).max(120),
  notify: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(1).max(80),
  body: z.string().max(120),
  url: z.string().max(300).refine((u) => u.startsWith("/") || /^https:\/\//.test(u), "url"),
});
export type Reminder = z.infer<typeof reminderSchema>;

export const subscriptionSchema = z.object({
  endpoint: z.string().url().max(800),
  keys: z.object({ p256dh: z.string().min(80).max(100), auth: z.string().min(16).max(32) }),
});

export const pushBodySchema = z.object({
  subscription: subscriptionSchema,
  reminders: z.array(reminderSchema).max(REMINDER_MAX),
  /** 켜자마자(또는 "시험 알림" 버튼) 이 기기에 확인 알림 한 번 */
  test: z.boolean().optional(),
});

/** 알림을 켰을 때 바로 보내는 확인 알림 */
export const TEST_MESSAGE = { title: "제주 하루 알림이 켜졌어요", body: "관심 등록한 행사·오일장 하루 전 오전 9시쯤 알려 드려요.", url: "/alerts", tag: "push-test" };

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** 관심 목록 → 하루 전 알림들(오늘 이후에 알릴 것만, 알릴 날 순) */
export function remindersFor(list: Interest[], today: Ymd, file: MarketFile = marketData): Reminder[] {
  const out: Reminder[] = [];
  for (const it of list) {
    if (it.kind === "event") {
      const notify = addDays(it.start, -1);
      if (notify < today) continue;
      out.push({
        id: `event:${it.id}:${it.start}`,
        notify,
        title: cut(`내일 시작 · ${it.title}`, 80),
        body: `관심 행사 · ${formatMonthDay(it.start)}${it.end !== it.start ? `~${formatMonthDay(it.end)}` : ""}`,
        url: it.link && /^https:\/\//.test(it.link) ? it.link.slice(0, 300) : "/events",
      });
    } else {
      const m = marketById(it.id, file);
      if (!m) continue;
      for (const d of upcomingDates(m, addDays(today, 1), MARKET_AHEAD)) {
        out.push({ id: `market:${m.id}:${d}`, notify: addDays(d, -1), title: cut(`내일 장날 · ${m.name}`, 80), body: `관심 오일장 · ${formatMonthDay(d)}`, url: `/market/${m.id}` });
      }
    }
  }
  return out.sort((a, b) => (a.notify < b.notify ? -1 : a.notify > b.notify ? 1 : 0)).slice(0, REMINDER_MAX);
}

/** 오늘 보낼 것. 같은 날 같은 장이 여러 개면 한 알림으로 묶는다. */
export function dueToday(reminders: Reminder[], today: Ymd): { title: string; body: string; url: string; tag: string }[] {
  const due = reminders.filter((r) => r.notify === today);
  if (due.length <= 2) return due.map((r) => ({ title: r.title, body: r.body, url: r.url, tag: r.id }));
  return [{ title: `내일 관심 일정 ${due.length}개`, body: cut(due.map((r) => r.title.replace(/^내일 (시작|장날) · /, "")).join(", "), 120), url: "/alerts", tag: `bundle:${today}` }];
}
