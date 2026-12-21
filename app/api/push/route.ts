// 휴대폰 알림 켜기/끄기. 기기가 보낸 구독 정보와 "하루 전·당일" 알림 목록을 저장하거나 지운다.
import { NextResponse } from "next/server";
import { z } from "zod";
import { pushBodySchema, TEST_MESSAGE } from "@/lib/push/reminders";
import { isPushEndpoint, sendPush } from "@/lib/push/webpush";
import { pushConfig, rpc } from "@/lib/push/server";

export const dynamic = "force-dynamic";
const MAX_BODY = 32_000;

async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new Error("too large");
  return JSON.parse(text);
}

export async function POST(req: Request) {
  if (!pushConfig().ready) return NextResponse.json({ error: "휴대폰 알림이 아직 준비되지 않았어요." }, { status: 503 });
  let body: z.infer<typeof pushBodySchema>;
  try {
    body = pushBodySchema.parse(await readJson(req));
  } catch {
    return NextResponse.json({ error: "알림 정보가 올바르지 않아요." }, { status: 400 });
  }
  if (!isPushEndpoint(body.subscription.endpoint)) return NextResponse.json({ error: "지원하지 않는 브라우저예요." }, { status: 400 });
  try {
    await rpc("push_save", { p_endpoint: body.subscription.endpoint, p_p256dh: body.subscription.keys.p256dh, p_auth: body.subscription.keys.auth, p_reminders: body.reminders });
    // 확인 알림: 실제로 폰까지 닿는지 바로 알 수 있게(같은 기기에만, 요청한 때만)
    const test = body.test ? await sendPush({ endpoint: body.subscription.endpoint, p256dh: body.subscription.keys.p256dh, auth: body.subscription.keys.auth }, TEST_MESSAGE, pushConfig().vapid, 600) : null;
    return NextResponse.json({ ok: true, count: body.reminders.length, test });
  } catch {
    return NextResponse.json({ error: "알림 설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!pushConfig().ready) return NextResponse.json({ ok: true });
  let endpoint: string;
  try {
    endpoint = z.object({ endpoint: z.string().url().max(800) }).parse(await readJson(req)).endpoint;
  } catch {
    return NextResponse.json({ error: "알림 정보가 올바르지 않아요." }, { status: 400 });
  }
  try {
    await rpc("push_remove", { p_endpoint: endpoint });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 503 });
  }
}
