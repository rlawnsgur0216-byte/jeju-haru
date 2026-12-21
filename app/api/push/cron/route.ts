// 매일 오전(vercel.json crons: 00:00 UTC = 09:00 KST 무렵) Vercel이 부른다. 오늘이 "하루 전"이거나 "당일"인 관심 일정 알림을 보낸다.
// Vercel이 Authorization: Bearer <CRON_SECRET>을 붙여 부르고, 같은 값으로 Supabase push_claim을 연다.
import { NextResponse } from "next/server";
import { z } from "zod";
import { kst } from "@/lib/date";
import { dueToday, reminderSchema } from "@/lib/push/reminders";
import { sendPush } from "@/lib/push/webpush";
import { pushConfig, rpc } from "@/lib/push/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const rowSchema = z.object({ endpoint: z.string(), p256dh: z.string(), auth: z.string(), reminders: z.array(z.unknown()) });

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "forbidden" }, { status: 401 });
  const cfg = pushConfig();
  if (!cfg.ready) return NextResponse.json({ error: "push not configured" }, { status: 503 });

  const today = kst().ymd;
  let rows: z.infer<typeof rowSchema>[];
  try {
    rows = z.array(rowSchema).parse(await rpc("push_claim", { p_token: secret, p_day: today }));
  } catch {
    return NextResponse.json({ error: "claim failed" }, { status: 503 });
  }

  const count = { devices: rows.length, sent: 0, gone: 0, error: 0 };
  for (const row of rows) {
    const reminders = row.reminders.map((r) => reminderSchema.safeParse(r)).filter((r) => r.success).map((r) => r.data);
    for (const msg of dueToday(reminders, today)) {
      const r = await sendPush({ endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth }, msg, cfg.vapid);
      count[r === "sent" ? "sent" : r === "gone" ? "gone" : "error"]++;
      if (r === "gone") {
        await rpc("push_remove", { p_endpoint: row.endpoint }).catch(() => {});
        break;
      }
    }
  }
  await rpc("push_prune", { p_token: secret }).catch(() => {});
  // 기록에는 숫자만 남긴다(주소·제목은 남기지 않음)
  console.info("[push/cron]", today, JSON.stringify(count));
  return NextResponse.json({ ok: true, today, ...count });
}
