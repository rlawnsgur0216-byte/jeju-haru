// 웹 푸시 서버 설정과 Supabase 함수 호출(서버 전용). 비밀값(VAPID_PRIVATE_KEY, CRON_SECRET)은 .env·Vercel 환경변수에만 둔다.
// Supabase는 공개(publishable) 키로 함수(push_save·push_remove·push_claim)만 부른다: supabase/migrations/006_push.sql

export const SITE_URL = "https://jeju-haru.vercel.app";

export function pushConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  return {
    ready: Boolean(publicKey && privateKey && url && key),
    vapid: { publicKey, privateKey, subject: SITE_URL },
    db: { url, key },
  };
}

/** Supabase 함수 호출. 실패하면 오류를 던진다(내용은 기록하지 않음). */
export async function rpc<T = unknown>(name: string, args: Record<string, unknown>): Promise<T> {
  const { db } = pushConfig();
  const res = await fetch(`${db.url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: db.key, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`rpc ${name} ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
