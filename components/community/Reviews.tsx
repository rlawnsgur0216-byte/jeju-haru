"use client";
// 커뮤니티 피드와 그 부품(로그인 안내, 신고 창). 예전 '행사 | 후기' 화면이 2026-12-18에 커뮤니티 탭으로 커졌다.
// 피드에는 숨겨지지 않은 '공개' 글만, 그 아래에 예시 글(data/sample-posts.json, '예시' 표시)을 둔다.
// 저장하는 것: 닉네임, 글, 사진(위치정보 지움), 고른 행사·장터 번호와 이름, 직접 적은 장소 이름, 다녀온 날. 위치·좌표는 저장하지 않는다.
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { matchesQuery, normQuery, relatedTerms } from "@/lib/community/hashtags";
import Link from "next/link";
import { supabase } from "@/lib/community/client";
import { POST_SELECT, REPORT_REASONS, TAG_LABEL, friendlyError, type Post, type ReportReason, type TagType } from "@/lib/community/posts";
import { samplePosts } from "@/lib/community/samples";
import { Card, EmptyState, ErrorState, LoadingBlock, Notice, SpinRing } from "../ui";
import { useOnline } from "../hooks";
import { Sheet } from "./Sheet";
import { signInWithKakao, type AuthState } from "./useAuth";
import { PostCard, fromPost, fromSample, type PostView } from "./PostCard";

type Filter = "all" | TagType;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "event", label: "행사" },
  { id: "market", label: "오일장" },
  { id: "place", label: "장소" },
  { id: "free", label: "일상" },
];

type ListState = { status: "loading" } | { status: "error"; error: string } | { status: "ok"; posts: Post[] };

/** 로그인 안내 카드(커뮤니티·내 정보 공용) */
export function LoginCard({ next, message, compact = false }: { next: string; message?: string; compact?: boolean }) {
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function login() {
    setBusy(true);
    const e = await signInWithKakao(next);
    if (e) {
      setErr(e);
      setBusy(false);
    }
  }
  return (
    <Card className="px-5 py-4">
      <p className="text-body text-ink-primary">{message ?? "로그인하면 다녀온 곳을 기록하고 공유할 수 있어요."}</p>
      {!compact && <p className="mt-1 text-caption text-ink-secondary">글에는 닉네임만 보여요. 이메일·프로필 사진 제공은 선택이고, 위치는 저장하지 않아요.</p>}
      <button
        type="button"
        onClick={login}
        disabled={busy || !online}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-r16 bg-citrus-soft px-4 text-body font-medium text-citrus-ink disabled:opacity-60"
      >
        {busy ? <SpinRing size={20} /> : null} 카카오로 로그인
      </button>
      {err && (
        <p role="alert" className="mt-2 text-caption text-risk">
          {err}
        </p>
      )}
      <p className="mt-2 text-caption text-ink-secondary">
        로그인하면{" "}
        <Link href="/privacy" className="text-sea underline">
          개인정보 처리방침
        </Link>
        에 동의하는 것으로 봐요.
      </p>
    </Card>
  );
}

export function CommunityFeed({ auth, reloadKey, onEdit, flash }: { auth: AuthState; reloadKey: number; onEdit: (p: Post) => void; flash: (m: string) => void }) {
  const online = useOnline();
  const [filter, setFilter] = useState<Filter>("all");
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [reporting, setReporting] = useState<PostView | null>(null);
  const [query, setQuery] = useState("");
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const me = auth.status === "signedIn" ? auth.user.id : null;

  const load = useCallback(async () => {
    const sb = supabase();
    if (!sb) return;
    setList({ status: "loading" });
    let q = sb.from("posts").select(POST_SELECT).eq("visibility", "public").order("created_at", { ascending: false }).limit(50);
    if (filter !== "all") q = q.eq("tag_type", filter);
    const { data, error } = await q;
    if (error) return setList({ status: "error", error: friendlyError(error, !navigator.onLine) });
    const rows = (data ?? []) as unknown as Post[];
    // 내가 좋아요 누른 글(로그인했고 005 SQL이 적용된 경우만. 실패해도 목록은 그대로 보인다)
    let liked = new Set<string>();
    if (me && rows.length && rows.some((r) => typeof r.like_count === "number")) {
      const { data: mine } = await sb.from("post_likes").select("post_id").eq("user_id", me).in("post_id", rows.map((r) => r.id));
      liked = new Set((mine ?? []).map((m: { post_id: string }) => m.post_id));
    }
    setLikedIds(liked);
    setList({ status: "ok", posts: rows });
  }, [filter, me]);

  useEffect(() => {
    if (auth.status === "loading" || auth.status === "off") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버에서 목록을 읽어 오는 효과
    void load();
  }, [load, auth.status, me, reloadKey]);

  const allSamples = samplePosts.filter((s) => filter === "all" || s.tag_type === filter).map(fromSample);
  const allPosts = list.status === "ok" ? list.posts.map((p) => fromPost(p, likedIds.has(p.id))) : [];
  const searching = normQuery(query) !== "";
  const samples = allSamples.filter((p) => matchesQuery(p, query));
  const posts = allPosts.filter((p) => matchesQuery(p, query));
  // 태그·관련 검색어는 실제 사용자 글에서만 센다(예시 글은 빼서, 공유 글이 없으면 이 줄을 숨긴다)
  // 추천 태그(글 0개)는 빼고, 실제 글에 쓰인 것만 남긴다. 공유 글이 없으면 이 줄 전체가 숨는다.
  const related = allPosts.length ? relatedTerms(allPosts, query, 8).filter((r) => r.count > 0) : [];
  const searchTag = (tag: string) => {
    setQuery(`#${tag}`);
    searchRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <div>
      <div role="group" aria-label="글 종류" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-11 shrink-0 rounded-full border px-4 text-body ${filter === f.id ? "border-sea bg-sea-soft font-medium text-sea" : "border-line bg-bg-raised text-ink-secondary"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div role="search" className="mt-3">
        <label className="relative block">
          <span className="sr-only">글 검색(낱말이나 #태그)</span>
          <Search size={18} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-tertiary" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="낱말이나 #태그로 글 찾기"
            enterKeyHint="search"
            className="h-11 w-full rounded-full border border-line bg-bg-raised pr-11 pl-10 text-body text-ink-primary outline-none focus:border-sea"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="검색어 지우기" className="absolute top-0 right-0 flex h-11 w-11 items-center justify-center text-ink-secondary">
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          )}
        </label>
        {related.length > 0 && (
          <div className="mt-2">
            <p id="related-title" className="px-1 text-label font-semibold text-ink-secondary">
              {searching ? "관련 검색어" : "많이 쓰인 태그"}
            </p>
            <div role="group" aria-labelledby="related-title" className="no-scrollbar -mx-5 mt-1 flex gap-2 overflow-x-auto px-5 pb-1">
              {related.map((r) => (
                <button
                  key={r.term}
                  type="button"
                  onClick={() => setQuery(r.isTag ? `#${r.term}` : r.term)}
                  className="min-h-11 shrink-0 rounded-full border border-line bg-bg-raised px-3 text-body text-sea"
                >
                  {r.isTag ? `#${r.term}` : r.term}
                  {r.count > 0 && <span className="ml-1 font-num text-caption text-ink-secondary">{r.count}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        {searching && (
          <p className="mt-1 px-1 text-caption text-ink-secondary" aria-live="polite">
            &lsquo;{query.trim()}&rsquo; 검색 결과 {posts.length + samples.length}개{list.status === "ok" && list.posts.length >= 50 ? " · 최근 글 50개 안에서 찾아요" : ""}
          </p>
        )}
      </div>

      <h2 className="sr-only">공유된 글</h2>
      {auth.status === "off" && (
        <div className="mt-3">
          <Notice>이 버전에는 커뮤니티 서버가 연결되어 있지 않아 예시 글만 보여요.</Notice>
        </div>
      )}
      {auth.status !== "off" && list.status === "loading" && <LoadingBlock label="공유된 글 불러오는 중…" className="mt-3 h-[200px] rounded-r20" />}
      {auth.status !== "off" && list.status === "error" && (
        <Card className="mt-3">
          <ErrorState title="공유된 글을 불러오지 못했어요" body={list.error} onRetry={load} />
        </Card>
      )}
      {auth.status !== "off" && list.status === "ok" && posts.length === 0 && searching && (
        <Card className="mt-3">
          <EmptyState title={`'${query.trim()}'이(가) 들어간 공유 글이 없어요`} body="다른 낱말로 찾거나 위의 관련 검색어를 눌러 보세요." />
        </Card>
      )}
      {auth.status !== "off" && list.status === "ok" && posts.length === 0 && !searching && (
        <Card className="mt-3">
          <EmptyState title={filter === "all" ? "아직 공유된 글이 없어요" : `${TAG_LABEL[filter]} 글이 아직 없어요`} body="다녀온 곳의 첫 기록을 공유해 보세요. 아래는 이렇게 쓰면 된다는 예시예요." />
        </Card>
      )}
      <ul className="mt-3 flex flex-col gap-3">
        {posts.map((p) => (
          <li key={p.id + (p.liked ? ":l" : "")}>
            <PostCard
              p={p}
              me={me}
              likeable
              canAct={online && !!me}
              onEdit={() => {
                const raw = list.status === "ok" ? list.posts.find((x) => x.id === p.id) : null;
                if (raw) onEdit(raw);
              }}
              onDeleted={() => {
                setList((s) => (s.status !== "ok" ? s : { status: "ok", posts: s.posts.filter((x) => x.id !== p.id) }));
                flash("글을 지웠어요.");
              }}
              onReport={me ? () => setReporting(p) : undefined}
              onTag={searchTag}
            />
          </li>
        ))}
      </ul>

      {samples.length > 0 && (
        <section aria-labelledby="sample-title" className="mt-6">
          <h2 id="sample-title" className="px-1 text-label font-semibold text-ink-secondary">
            예시 글 · 실제 사용자 글이 아니에요
          </h2>
          <ul className="mt-2 flex flex-col gap-3">
            {samples.map((p) => (
              <li key={p.id}>
                <PostCard p={p} me={me} canAct={false} onTag={searchTag} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-3 px-1 text-caption text-ink-secondary">글은 사용자가 쓴 개인 경험이에요. 운영 시간·요금은 공식 안내로 확인해 주세요. 신고가 3건 모이면 글이 자동으로 숨겨져요.</p>

      {reporting && (
        <ReportSheet
          post={reporting}
          onClose={() => setReporting(null)}
          onDone={() => {
            setReporting(null);
            flash("신고했어요. 확인해 볼게요.");
          }}
        />
      )}
    </div>
  );
}

export function ReportSheet({ post, onClose, onDone }: { post: PostView; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState<ReportReason | "">("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return setErr("신고 이유를 골라 주세요.");
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.from("reports").insert({ post_id: post.id, reason });
    setBusy(false);
    if (error) return setErr(friendlyError(error, !navigator.onLine));
    onDone();
  }

  return (
    <Sheet title="이 글 신고하기" onClose={onClose}>
      <form onSubmit={send}>
        <p className="text-caption text-ink-secondary">
          {post.nickname}님의 {TAG_LABEL[post.tag_type]} 글{post.tag_name ? ` · ${post.tag_name}` : ""}
        </p>
        <fieldset className="mt-2">
          <legend className="sr-only">신고 이유</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.id} className="flex min-h-11 items-center gap-3 text-body text-ink-primary">
              <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="h-5 w-5 accent-[var(--brand-sea)]" />
              {r.label}
            </label>
          ))}
        </fieldset>
        {err && (
          <p role="alert" className="mt-2 text-caption text-risk">
            {err}
          </p>
        )}
        <button type="submit" disabled={busy} className="mt-3 mb-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-r16 bg-risk text-body font-medium text-on-brand disabled:opacity-60">
          {busy && <SpinRing size={20} tone="deep" />} 신고하기
        </button>
      </form>
    </Sheet>
  );
}
