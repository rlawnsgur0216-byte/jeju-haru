"use client";
// 내 정보: 닉네임 바꾸기, 내가 쓴 추천, 로그아웃, 탈퇴(계정·글·신고 모두 지움).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/community/client";
import { LIMIT, POST_SELECT, TAG_LABEL, friendlyError, type Post } from "@/lib/community/posts";
import { BackLink } from "../BackLink";
import { Card, EmptyState, LoadingBlock, Notice, PageHeader, SpinRing } from "../ui";
import { useOnline } from "../hooks";
import { signInWithKakao, signOut, useAuth } from "../community/useAuth";

export function MeScreen() {
  const online = useOnline();
  const router = useRouter();
  const { state: auth, reload } = useAuth();
  const [nick, setNick] = useState<string | null>(null);
  const [nickMsg, setNickMsg] = useState<{ tone: "sea" | "risk"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [postsErr, setPostsErr] = useState<string | null>(null);
  const [leave, setLeave] = useState<"idle" | "confirm" | "busy">("idle");
  const [leaveErr, setLeaveErr] = useState<string | null>(null);
  const uid = auth.status === "signedIn" ? auth.user.id : null;
  const nickname = auth.status === "signedIn" ? (auth.nickname ?? "") : "";

  const loadPosts = useCallback(async () => {
    const sb = supabase();
    if (!sb || !uid) return;
    const { data, error } = await sb.from("posts").select(POST_SELECT).eq("user_id", uid).order("created_at", { ascending: false });
    if (error) setPostsErr(friendlyError(error, !navigator.onLine));
    else setPosts((data ?? []) as unknown as Post[]);
  }, [uid]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버에서 내 글을 읽어 오는 효과
    void loadPosts();
  }, [loadPosts]);

  const shell = (children: React.ReactNode) => (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <div className="pt-3">
        <BackLink fallback="/events?tab=reviews" />
      </div>
      <PageHeader eyebrow="후기 계정" title="내 정보" />
      {children}
      <p className="mt-4 px-1 text-caption text-ink-secondary">
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-sea underline">
          개인정보 처리방침
        </Link>
      </p>
    </main>
  );

  if (auth.status === "off") return shell(<Card><EmptyState title="후기 기능이 연결되어 있지 않아요" /></Card>);
  if (auth.status === "loading") return shell(<LoadingBlock label="내 정보 불러오는 중…" className="h-[200px] rounded-r20" />);
  if (auth.status === "signedOut")
    return shell(
      <Card className="px-5 py-5">
        <p className="text-body text-ink-primary">로그인하지 않았어요.</p>
        <button type="button" disabled={!online} onClick={() => signInWithKakao("/me")} className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-r16 bg-citrus-soft text-body font-medium text-citrus-ink disabled:opacity-60">
          카카오로 로그인
        </button>
      </Card>,
    );

  const value = nick ?? nickname;

  async function saveNick(e: React.FormEvent) {
    e.preventDefault();
    const n = value.trim();
    if (n.length < 1 || n.length > LIMIT.nickname) return setNickMsg({ tone: "risk", text: `닉네임은 1~${LIMIT.nickname}자로 적어 주세요.` });
    const sb = supabase();
    if (!sb || !uid) return;
    setSaving(true);
    const { error } = await sb.from("profiles").update({ nickname: n }).eq("id", uid);
    setSaving(false);
    if (error) return setNickMsg({ tone: "risk", text: friendlyError(error, !navigator.onLine) });
    setNickMsg({ tone: "sea", text: "닉네임을 바꿨어요." });
    setNick(null);
    await reload();
  }

  async function logout() {
    await signOut();
    router.push("/events?tab=reviews");
  }

  async function deleteAccount() {
    const sb = supabase();
    if (!sb) return;
    setLeave("busy");
    setLeaveErr(null);
    const { error } = await sb.rpc("delete_my_account");
    if (error) {
      setLeave("confirm");
      return setLeaveErr(friendlyError(error, !navigator.onLine));
    }
    await signOut();
    router.push("/events?tab=reviews");
  }

  return shell(
    <>
      {!online && (
        <div className="mb-2">
          <Notice>오프라인이에요. 바꾸기·탈퇴는 인터넷이 연결되면 할 수 있어요.</Notice>
        </div>
      )}
      <Card className="px-5 py-4" aria-labelledby="me-nick">
        <h2 id="me-nick" className="text-heading">닉네임</h2>
        <form onSubmit={saveNick} className="mt-2 flex gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">닉네임</span>
            <input value={value} onChange={(e) => setNick(e.target.value)} maxLength={LIMIT.nickname} className="h-11 w-full rounded-r12 border border-line bg-bg-base px-3 text-body text-ink-primary outline-none focus:border-sea" />
          </label>
          <button type="submit" disabled={saving || !online || value.trim() === nickname} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-r12 bg-sea px-4 text-body font-medium text-on-brand disabled:opacity-50">
            {saving && <SpinRing size={16} tone="deep" />} 저장
          </button>
        </form>
        <p className="mt-1 text-caption text-ink-secondary">추천 글에 이 이름이 보여요. 실명 대신 별명을 권해요.</p>
        {nickMsg && <p role="status" className={`mt-1 text-caption ${nickMsg.tone === "risk" ? "text-risk" : "text-sea"}`}>{nickMsg.text}</p>}
      </Card>

      <Card className="mt-3 px-5 py-4" aria-labelledby="me-posts">
        <h2 id="me-posts" className="text-heading">
          내가 쓴 추천 {posts && <span className="font-num text-caption font-normal text-ink-secondary">{posts.length}개</span>}
        </h2>
        {postsErr && <p role="alert" className="mt-2 text-caption text-risk">{postsErr}</p>}
        {!posts && !postsErr && <LoadingBlock label="내 글 불러오는 중…" className="mt-2 h-[80px] rounded-r12" />}
        {posts && posts.length === 0 && <p className="mt-2 text-body text-ink-secondary">아직 쓴 추천이 없어요.</p>}
        {posts && posts.length > 0 && (
          <ul className="mt-1 divide-y divide-line">
            {posts.map((p) => (
              <li key={p.id} className="py-3">
                <p className="text-caption font-medium text-sea">
                  {TAG_LABEL[p.tag_type]} · {p.tag_name}
                  {p.hidden && <span className="ml-1 text-warn">(숨겨짐)</span>}
                </p>
                <p className="mt-1 line-clamp-2 text-body text-ink-primary">{p.body}</p>
              </li>
            ))}
          </ul>
        )}
        <Link href="/events?tab=reviews" className="inline-flex min-h-11 items-center text-caption font-medium text-sea">
          후기에서 고치기·지우기
        </Link>
      </Card>

      <Card className="mt-3 px-5 py-4" aria-labelledby="me-account">
        <h2 id="me-account" className="text-heading">계정</h2>
        <button type="button" onClick={logout} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-r12 border border-line text-body font-medium text-ink-primary">
          로그아웃
        </button>
        {leave === "idle" ? (
          <button type="button" disabled={!online} onClick={() => setLeave("confirm")} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-r12 text-body text-risk disabled:opacity-50">
            탈퇴하기
          </button>
        ) : (
          <div role="group" aria-label="탈퇴 확인" className="mt-3 rounded-r12 bg-risk-soft px-4 py-3">
            <p className="text-body font-medium text-risk">정말 탈퇴할까요?</p>
            <p className="mt-1 text-caption text-ink-primary">닉네임과 내가 쓴 추천 {posts?.length ?? 0}개, 신고 기록이 모두 바로 지워지고 되돌릴 수 없어요.</p>
            {leaveErr && <p role="alert" className="mt-1 text-caption text-risk">{leaveErr}</p>}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setLeave("idle")} disabled={leave === "busy"} className="min-h-11 rounded-r12 border border-line bg-bg-raised text-body text-ink-primary">
                취소
              </button>
              <button type="button" onClick={deleteAccount} disabled={leave === "busy"} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-r12 bg-risk text-body font-medium text-on-brand">
                {leave === "busy" && <SpinRing size={16} tone="deep" />} 탈퇴
              </button>
            </div>
          </div>
        )}
        <p className="mt-2 text-caption text-ink-secondary">카카오와의 연결은 카카오 앱 설정 &gt; 연결된 서비스 관리에서 끊을 수 있어요.</p>
      </Card>
    </>,
  );
}
