"use client";
// 내 정보 탭: 로그인 관리(카카오), 내 기록(공개·나만 보기 글을 사진 격자로), 닉네임, 개인정보 처리방침, 로그아웃, 탈퇴.
// 탈퇴하면 계정·글·신고 기록·사진이 모두 지워진다(사진은 앱이 먼저 지우고, 나머지는 DB가 함께 지운다).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ClipboardCheck, FileText, Lock, LogOut, PenLine, Shield, Trash2, UserRound } from "lucide-react";
import { supabase } from "@/lib/community/client";
import { LIMIT, POST_SELECT, TAG_LABEL, friendlyError, type Post } from "@/lib/community/posts";
import { kst } from "@/lib/date";
import { Card, Chip, EmptyState, ErrorState, LoadingBlock, Notice, PageHeader, SpinRing } from "../ui";
import { useNow, useOnline } from "../hooks";
import { signOut, useAuth } from "../community/useAuth";
import { LoginCard } from "../community/Reviews";
import { Composer } from "../community/Composer";
import { PostCard, fromPost } from "../community/PostCard";
import { Sheet } from "../community/Sheet";
import { removeAllMyPhotos, usePhotoUrls } from "../community/photos";
import { INQUIRY_BUCKET } from "@/lib/community/inquiries";
import { InterestList } from "../InterestList";
import { CalendarSubscribe } from "../CalendarSubscribe";
import { StaySettings } from "../StaySettings";
import { PushSettings } from "../PushSettings";

type Shown = "all" | "public" | "private";

export function MeScreen() {
  const online = useOnline();
  const now = useNow();
  const router = useRouter();
  const { state: auth, reload } = useAuth();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [postsErr, setPostsErr] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>("all");
  const [open, setOpen] = useState<Post | null>(null);
  const [compose, setCompose] = useState<{ edit: Post | null } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [nickEdit, setNickEdit] = useState<string | null>(null);
  const [nickErr, setNickErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leave, setLeave] = useState<"idle" | "confirm" | "busy">("idle");
  const [leaveErr, setLeaveErr] = useState<string | null>(null);
  const uid = auth.status === "signedIn" ? auth.user.id : null;
  const nickname = auth.status === "signedIn" ? (auth.nickname ?? "제주 손님") : "";

  const loadPosts = useCallback(async () => {
    const sb = supabase();
    if (!sb || !uid) return;
    setPostsErr(null);
    const { data, error } = await sb.from("posts").select(POST_SELECT).eq("user_id", uid).order("created_at", { ascending: false });
    if (error) setPostsErr(friendlyError(error, !navigator.onLine));
    else setPosts((data ?? []) as unknown as Post[]);
  }, [uid]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버에서 내 글을 읽어 오는 효과
    void loadPosts();
  }, [loadPosts]);

  async function saveNick(e: React.FormEvent) {
    e.preventDefault();
    const n = (nickEdit ?? "").trim();
    if (n.length < 1 || n.length > LIMIT.nickname) return setNickErr(`닉네임은 1~${LIMIT.nickname}자로 적어 주세요.`);
    const sb = supabase();
    if (!sb || !uid) return;
    setSaving(true);
    const { error } = await sb.from("profiles").update({ nickname: n }).eq("id", uid);
    setSaving(false);
    if (error) return setNickErr(friendlyError(error, !navigator.onLine));
    setNickEdit(null);
    setNickErr(null);
    setMsg("닉네임을 바꿨어요.");
    await reload();
    void loadPosts();
  }

  async function logout() {
    await signOut();
    setPosts(null);
    router.refresh();
  }

  async function deleteAccount() {
    const sb = supabase();
    if (!sb || !uid) return;
    setLeave("busy");
    setLeaveErr(null);
    try {
      await removeAllMyPhotos(sb, uid);
      await removeAllMyPhotos(sb, uid, INQUIRY_BUCKET);
    } catch {}
    const { error } = await sb.rpc("delete_my_account");
    if (error) {
      setLeave("confirm");
      return setLeaveErr(friendlyError(error, !navigator.onLine));
    }
    await signOut();
    setPosts(null);
    setLeave("idle");
    setMsg("탈퇴했어요. 그동안 고마웠어요.");
  }

  const list = (posts ?? []).filter((p) => shown === "all" || p.visibility === shown);
  const counts = { public: posts?.filter((p) => p.visibility === "public").length ?? 0, private: posts?.filter((p) => p.visibility === "private").length ?? 0 };

  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <PageHeader eyebrow="로그인 · 내 기록" title="내 정보" />
      {msg && (
        <div className="mb-3">
          <Notice tone="sea">{msg}</Notice>
        </div>
      )}
      {!online && (
        <div className="mb-3">
          <Notice>오프라인이에요. 로그인·글쓰기·바꾸기는 인터넷이 연결되면 할 수 있어요.</Notice>
        </div>
      )}

      {auth.status === "off" && (
        <Card>
          <EmptyState title="계정 기능이 연결되어 있지 않아요" body="이 버전에는 로그인 서버가 없어서 내 기록을 쓸 수 없어요. 날씨·배출·장터는 그대로 쓸 수 있어요." />
        </Card>
      )}
      {auth.status === "loading" && <LoadingBlock label="내 정보 불러오는 중…" className="h-[160px] rounded-r20" />}
      {auth.status === "signedOut" && <LoginCard next="/me" message="로그인하면 다녀온 곳을 사진과 함께 기록하고, 원하면 커뮤니티에 공유할 수 있어요." />}

      {auth.status === "signedIn" && (
        <>
          {/* 프로필 */}
          <Card className="px-5 py-4" aria-labelledby="me-profile">
            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-sea-soft text-title-m text-sea" aria-hidden>
                {nickname.slice(0, 1) || <UserRound size={28} />}
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="me-profile" className="truncate text-heading text-ink-primary">
                  {nickname}
                </h2>
                <p className="text-caption text-ink-secondary">카카오로 로그인함</p>
                {nickEdit === null && (
                  <button type="button" disabled={!online} onClick={() => setNickEdit(nickname)} className="-ml-2 inline-flex min-h-11 items-center px-2 text-caption font-medium text-sea disabled:opacity-50">
                    닉네임 바꾸기
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={!online}
                onClick={() => setCompose({ edit: null })}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-sea px-4 text-body font-medium text-sea disabled:opacity-50"
              >
                <PenLine size={16} strokeWidth={1.75} aria-hidden /> 글쓰기
              </button>
            </div>
            {nickEdit !== null && (
              <form onSubmit={saveNick} className="mt-3">
                <div className="flex gap-2">
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">새 닉네임</span>
                    <input value={nickEdit} onChange={(e) => setNickEdit(e.target.value)} maxLength={LIMIT.nickname} className="h-11 w-full rounded-r12 border border-line bg-bg-base px-3 text-body text-ink-primary outline-none focus:border-sea" />
                  </label>
                  <button type="submit" disabled={saving || !online} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-r12 bg-sea px-4 text-body font-medium text-on-brand disabled:opacity-50">
                    {saving && <SpinRing size={16} tone="deep" />} 저장
                  </button>
                  <button type="button" onClick={() => setNickEdit(null)} className="min-h-11 shrink-0 px-2 text-body text-ink-secondary">
                    취소
                  </button>
                </div>
                <p className="mt-1 text-caption text-ink-secondary">글에 이 이름이 보여요. 실명 대신 별명을 권해요.</p>
                {nickErr && (
                  <p role="alert" className="mt-1 text-caption text-risk">
                    {nickErr}
                  </p>
                )}
              </form>
            )}
          </Card>

          {/* 내 기록 */}
          <Card className="mt-3 px-5 py-4" aria-labelledby="me-posts">
            <h2 id="me-posts" className="text-heading">
              내 기록 {posts && <span className="font-num text-body font-normal text-ink-secondary">{posts.length}</span>}
            </h2>
            <div role="group" aria-label="내 기록 보기" className="mt-2 flex gap-2">
              {(
                [
                  { id: "all", label: "전체" },
                  { id: "public", label: `공유 ${counts.public}` },
                  { id: "private", label: `나만 보기 ${counts.private}` },
                ] as const
              ).map((f) => (
                <button key={f.id} type="button" aria-pressed={shown === f.id} onClick={() => setShown(f.id)} className={`min-h-11 rounded-full border px-3 text-caption ${shown === f.id ? "border-sea bg-sea-soft font-medium text-sea" : "border-line text-ink-secondary"}`}>
                  {f.label}
                </button>
              ))}
            </div>
            {postsErr && <ErrorState title="내 기록을 불러오지 못했어요" body={postsErr} onRetry={loadPosts} />}
            {!posts && !postsErr && <LoadingBlock label="내 기록 불러오는 중…" className="mt-3 h-[120px] rounded-r12" />}
            {posts && list.length === 0 && <p className="mt-3 text-body text-ink-secondary">{posts.length === 0 ? "아직 작성한 기록이 없어요. 다녀온 곳을 사진과 함께 남겨 보세요." : "이 보기에 맞는 기록이 없어요."}</p>}
            {posts && list.length > 0 && (
              <ul className="mt-3 grid grid-cols-3 gap-1.5">
                {list.map((p) => (
                  <li key={p.id}>
                    <Tile p={p} onOpen={() => setOpen(p)} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      <StaySettings />
      <InterestList />
      <PushSettings />
      <CalendarSubscribe />

      {/* 메뉴 */}
      <Card className="mt-3 px-2 py-1" aria-label="설정과 안내">
        <ul className="divide-y divide-line">
          <li>
            <Link href="/start" className="flex min-h-14 items-center gap-3 px-3 text-body text-ink-primary">
              <ClipboardCheck size={20} strokeWidth={1.75} className="text-sea" aria-hidden />
              <span className="flex-1">입주 첫 주 체크리스트</span>
              <ChevronRight size={18} strokeWidth={1.75} className="text-ink-tertiary" aria-hidden />
            </Link>
          </li>
          <li>
            <Link href="/privacy" className="flex min-h-14 items-center gap-3 px-3 text-body text-ink-primary">
              <FileText size={20} strokeWidth={1.75} className="text-sea" aria-hidden />
              <span className="flex-1">개인정보 처리방침</span>
              <ChevronRight size={18} strokeWidth={1.75} className="text-ink-tertiary" aria-hidden />
            </Link>
          </li>
          <li>
            <Link href="/inquiry" className="flex min-h-14 items-center gap-3 px-3 text-body text-ink-primary">
              <Shield size={20} strokeWidth={1.75} className="text-sea" aria-hidden />
              <span className="flex-1">문의하기{auth.status !== "signedIn" ? " (로그인 필요)" : ""}</span>
              <ChevronRight size={18} strokeWidth={1.75} className="text-ink-tertiary" aria-hidden />
            </Link>
          </li>
          {auth.status === "signedIn" && (
            <>
              <li>
                <button type="button" onClick={logout} className="flex min-h-14 w-full items-center gap-3 px-3 text-left text-body text-ink-primary">
                  <LogOut size={20} strokeWidth={1.75} className="text-sea" aria-hidden />
                  <span className="flex-1">로그아웃</span>
                </button>
              </li>
              <li>
                {leave === "idle" ? (
                  <button type="button" disabled={!online} onClick={() => setLeave("confirm")} className="flex min-h-14 w-full items-center gap-3 px-3 text-left text-body text-risk disabled:opacity-50">
                    <Trash2 size={20} strokeWidth={1.75} aria-hidden />
                    <span className="flex-1">회원 탈퇴</span>
                  </button>
                ) : (
                  <div role="group" aria-label="탈퇴 확인" className="my-2 rounded-r12 bg-risk-soft px-4 py-3">
                    <p className="text-body font-medium text-risk">정말 탈퇴할까요?</p>
                    <p className="mt-1 text-caption text-ink-primary">닉네임과 내 기록 {posts?.length ?? 0}개(사진 포함), 신고 기록이 모두 바로 지워지고 되돌릴 수 없어요.</p>
                    {leaveErr && (
                      <p role="alert" className="mt-1 text-caption text-risk">
                        {leaveErr}
                      </p>
                    )}
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setLeave("idle")} disabled={leave === "busy"} className="min-h-11 rounded-r12 border border-line bg-bg-raised text-body text-ink-primary">
                        취소
                      </button>
                      <button type="button" onClick={deleteAccount} disabled={leave === "busy"} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-r12 bg-risk text-body font-medium text-on-brand">
                        {leave === "busy" && <SpinRing size={16} tone="deep" />} 탈퇴
                      </button>
                    </div>
                    <p className="mt-2 text-caption text-ink-secondary">카카오와의 연결은 카카오 앱 설정 &gt; 연결된 서비스 관리에서 끊을 수 있어요.</p>
                  </div>
                )}
              </li>
            </>
          )}
        </ul>
      </Card>
      <p className="mt-4 text-center text-label text-ink-tertiary">제주하루 · 제주대 청년도약 AI 부트캠프 개인 프로젝트</p>

      {open && uid && (
        <Sheet title="내 기록" onClose={() => setOpen(null)}>
          <div className="pb-3">
            <PostCard
              p={fromPost(open)}
              me={uid}
              canAct={online}
              onEdit={() => {
                setCompose({ edit: open });
                setOpen(null);
              }}
              onDeleted={() => {
                setPosts((ps) => (ps ? ps.filter((x) => x.id !== open.id) : ps));
                setOpen(null);
                setMsg("기록을 지웠어요.");
              }}
            />
          </div>
        </Sheet>
      )}
      {compose && uid && now && (
        <Composer
          edit={compose.edit}
          uid={uid}
          today={kst(now).ymd}
          onClose={() => setCompose(null)}
          onSaved={(p, isNew) => {
            setCompose(null);
            setPosts((ps) => [p, ...(ps ?? []).filter((x) => x.id !== p.id)]);
            setMsg(isNew ? (p.visibility === "public" ? "기록을 남기고 커뮤니티에 공유했어요." : "나만 보기로 기록했어요.") : "기록을 고쳤어요.");
          }}
        />
      )}
    </main>
  );
}

/** 내 기록 격자 한 칸: 사진이 있으면 첫 사진, 없으면 글 앞부분 */
function Tile({ p, onOpen }: { p: Post; onOpen: () => void }) {
  const [url] = usePhotoUrls(p.photos.slice(0, 1));
  const label = `${TAG_LABEL[p.tag_type]}${p.tag_name ? ` ${p.tag_name}` : ""} 기록${p.visibility === "private" ? "(나만 보기)" : ""} 열기`;
  return (
    <button type="button" onClick={onOpen} aria-label={label} className="relative block aspect-square w-full overflow-hidden rounded-r8 bg-bg-sunken text-left">
      {p.photos.length > 0 ? (
        url ? (
          // eslint-disable-next-line @next/next/no-img-element -- 서명된 임시 주소
          <img src={url} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center">
            <SpinRing size={16} />
          </span>
        )
      ) : (
        <span className="line-clamp-5 block p-2 text-label text-ink-primary">{p.body}</span>
      )}
      <span className="absolute top-1 left-1 flex gap-1">
        {p.visibility === "private" && (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink-primary/70 text-on-deep">
            <Lock size={12} strokeWidth={2} aria-hidden />
          </span>
        )}
        {p.hidden && <Chip tone="warn">숨김</Chip>}
      </span>
    </button>
  );
}
