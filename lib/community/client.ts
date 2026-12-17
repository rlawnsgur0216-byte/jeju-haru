// Supabase 브라우저 연결(공개용 publishable 키만 사용). 비밀 키(secret)는 이 앱 어디에도 두지 않는다.
// 보안은 데이터베이스의 행 단위 규칙(RLS)과 권한이 지킨다: supabase/migrations/001_community.sql
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** .env(또는 Vercel 환경변수)에 두 값이 있어야 후기 기능이 켜진다. */
export const communityConfigured = Boolean(URL && KEY);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!communityConfigured) return null;
  if (!client) client = createBrowserClient(URL, KEY);
  return client;
}

export const SUPABASE_ENV = { url: URL, key: KEY };
