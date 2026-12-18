"use client";
// 커뮤니티 탭: 사람들이 '모두에게 공유'한 제주 기록(사진·글)을 본다. 글쓰기는 오른쪽 위 연필(로그인 뒤).
import { useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { PenLine } from "lucide-react";
import type { Post } from "@/lib/community/posts";
import { kst } from "@/lib/date";
import { Notice, PageHeader } from "../ui";
import { useNow, useOnline } from "../hooks";
import { useAuth } from "../community/useAuth";
import { CommunityFeed, LoginCard } from "../community/Reviews";
import { Composer } from "../community/Composer";

export function CommunityScreen() {
  const online = useOnline();
  const now = useNow();
  const params = useSearchParams();
  const { state: auth } = useAuth();
  const [compose, setCompose] = useState<{ edit: Post | null } | null>(null);
  const [askLogin, setAskLogin] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loginError = params.get("login_error");
  const uid = auth.status === "signedIn" ? auth.user.id : null;
  const loginRef = useRef<HTMLDivElement>(null);
  // 로그인 전에 글쓰기를 누르면: 로그인 카드를 펼치고 그 자리로 옮겨 "로그인이 필요해요"를 알린다
  const needLogin = () => {
    setAskLogin(true);
    setMsg("글쓰기는 로그인이 필요해요. 아래 카카오 로그인 뒤에 쓸 수 있어요.");
    requestAnimationFrame(() => {
      loginRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      loginRef.current?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
    });
  };

  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <PageHeader
        eyebrow="모두의 제주 기록"
        title="커뮤니티"
        right={
          auth.status !== "off" ? (
            <button
              type="button"
              disabled={!online || auth.status === "loading"}
              onClick={() => (uid ? setCompose({ edit: null }) : needLogin())}
              aria-label="글쓰기"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-sea text-on-brand disabled:opacity-50"
            >
              <PenLine size={20} strokeWidth={1.75} aria-hidden />
            </button>
          ) : undefined
        }
      />
      {loginError && (
        <div className="mb-3">
          <Notice tone="risk">로그인하지 못했어요: {loginError}</Notice>
        </div>
      )}
      {msg && (
        <div className="mb-3">
          <Notice tone="sea">{msg}</Notice>
        </div>
      )}
      {!online && (
        <div className="mb-3">
          <Notice>오프라인이에요. 글쓰기·고치기·신고는 인터넷이 연결되면 할 수 있어요.</Notice>
        </div>
      )}
      {(askLogin || auth.status === "signedOut") && !uid && (
        <div ref={loginRef} className="mb-3">
          <LoginCard next="/community" message="로그인하면 내 제주 기록을 사진과 함께 공유할 수 있어요." compact={!askLogin} />
        </div>
      )}

      <CommunityFeed auth={auth} reloadKey={reloadKey} onEdit={(p) => setCompose({ edit: p })} flash={setMsg} />

      {compose && uid && now && (
        <Composer
          edit={compose.edit}
          uid={uid}
          today={kst(now).ymd}
          onClose={() => setCompose(null)}
          onSaved={(p, isNew) => {
            setCompose(null);
            setReloadKey((k) => k + 1);
            setMsg(isNew ? (p.visibility === "public" ? "공유했어요. 고맙습니다!" : "나만 보기로 저장했어요. 내 정보에서 볼 수 있어요.") : "글을 고쳤어요.");
          }}
        />
      )}
    </main>
  );
}
