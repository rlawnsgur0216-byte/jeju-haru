// 카카오 로그인 뒤 돌아오는 곳: 받은 코드를 로그인 세션(쿠키)으로 바꾸고 원래 화면으로 보낸다.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { safeNext } from "@/lib/community/posts";

export const dynamic = "force-dynamic";

function back(origin: string, next: string, error?: string) {
  const to = new URL(next, origin);
  if (error) to.searchParams.set("login_error", error.slice(0, 120));
  return NextResponse.redirect(to);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (providerError) return back(url.origin, next, providerError);

  const code = url.searchParams.get("code");
  const SUPA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const SUPA_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!code || !SUPA_URL || !SUPA_KEY) return back(url.origin, next, "로그인 정보를 받지 못했어요");

  const store = await cookies();
  const sb = createServerClient(SUPA_URL, SUPA_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
  });
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("[auth] 세션 교환 실패:", error.status ?? "", error.code ?? error.name);
    return back(url.origin, next, "로그인을 마치지 못했어요");
  }
  return back(url.origin, next);
}
