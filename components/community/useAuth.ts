"use client";
// 로그인 상태와 내 닉네임. 로그인은 카카오(Supabase Auth), 위치·이메일은 받지 않는다.
import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { communityConfigured, supabase } from "@/lib/community/client";

export type AuthState =
  | { status: "off" } // .env에 Supabase 값이 없음
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; user: User; nickname: string | null };

export function useAuth() {
  const [state, setState] = useState<AuthState>(communityConfigured ? { status: "loading" } : { status: "off" });

  const load = useCallback(async (user: User | null) => {
    const sb = supabase();
    if (!sb) return;
    if (!user) {
      setState({ status: "signedOut" });
      return;
    }
    const { data } = await sb.from("profiles").select("nickname").eq("id", user.id).maybeSingle();
    setState({ status: "signedIn", user, nickname: data?.nickname ?? null });
  }, []);

  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    let alive = true;
    sb.auth.getSession().then(({ data }) => {
      if (alive) void load(data.session?.user ?? null);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      if (alive) void load(session?.user ?? null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [load]);

  const reload = useCallback(async () => {
    const sb = supabase();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    await load(data.session?.user ?? null);
  }, [load]);

  return { state, reload };
}

/** 카카오 로그인 시작. 끝나면 /auth/callback을 거쳐 next 화면으로 돌아온다. */
export async function signInWithKakao(next: string): Promise<string | null> {
  const sb = supabase();
  if (!sb) return "후기 기능이 아직 설정되지 않았어요.";
  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
  const { error } = await sb.auth.signInWithOAuth({ provider: "kakao", options: { redirectTo } });
  return error ? "카카오 로그인을 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요." : null;
}

export async function signOut() {
  await supabase()?.auth.signOut();
}
