"use client";
// 글 한 장(커뮤니티 피드·내 기록이 같이 씀): 작성자, 글, 사진(옆으로 넘기기), 다녀온 곳 태그, 고치기·지우기·신고.
import { splitBody } from "@/lib/community/hashtags";
import { useRef, useState } from "react";
import Link from "next/link";
import { Flag, Heart, Lock, MapPin, PartyPopper, Pencil, ShoppingBasket, Smile, Trash2 } from "lucide-react";
import { supabase } from "@/lib/community/client";
import { TAG_LABEL, friendlyError, placeSearchUrl, timeAgo, type Post, type TagType } from "@/lib/community/posts";
import type { SamplePost } from "@/lib/community/samples";
import { Chip, SpinRing } from "../ui";
import { removePhotos, usePhotoUrls } from "./photos";
import { Lightbox } from "./Lightbox";

const TAG_ICON: Record<TagType, typeof MapPin> = { event: PartyPopper, market: ShoppingBasket, place: MapPin, free: Smile };

/** 피드에 보일 모양(DB 글과 예시 글을 같은 모양으로) */
export interface PostView {
  id: string;
  nickname: string;
  tag_type: TagType;
  tag_ref: string | null;
  tag_name: string | null;
  body: string;
  photos: string[];
  alts: string[];
  credits: { author: string; license: string; license_url: string; source_url: string }[] | null;
  visited_on: string | null;
  created_at: string | null;
  /** 글쓴이가 보이기로 고른 제주살이 경력 문구 */
  career: string | null;
  edited: boolean;
  visibility: "public" | "private";
  hidden: boolean;
  user_id: string | null;
  sample: boolean;
  /** 좋아요 개수(null = 좋아요 기능이 아직 서버에 없음) */
  likes: number | null;
  /** 내가 누른 글인지 */
  liked: boolean;
}

export function fromPost(p: Post, liked = false): PostView {
  return {
    id: p.id,
    nickname: p.author?.nickname ?? "알 수 없음",
    tag_type: p.tag_type,
    tag_ref: p.tag_ref,
    tag_name: p.tag_name,
    body: p.body,
    photos: p.photos ?? [],
    alts: (p.photos ?? []).map((_, i) => `${p.author?.nickname ?? ""}님이 올린 사진 ${i + 1}`),
    credits: null,
    visited_on: p.visited_on,
    created_at: p.created_at,
    career: p.jeju_career ?? null,
    edited: new Date(p.updated_at).getTime() - new Date(p.created_at).getTime() > 1000,
    visibility: p.visibility ?? "public",
    hidden: p.hidden,
    user_id: p.user_id,
    sample: false,
    likes: typeof p.like_count === "number" ? p.like_count : null,
    liked,
  };
}

export function fromSample(s: SamplePost): PostView {
  return {
    id: s.id,
    nickname: "제주하루",
    tag_type: s.tag_type,
    tag_ref: s.tag_ref,
    tag_name: s.tag_name,
    body: s.body,
    photos: s.photos.map((p) => p.src),
    alts: s.photos.map((p) => p.alt),
    credits: s.photos.map(({ author, license, license_url, source_url }) => ({ author, license, license_url, source_url })),
    visited_on: null,
    created_at: null,
    career: null,
    edited: false,
    visibility: "public",
    hidden: false,
    user_id: null,
    sample: true,
    likes: null,
    liked: false,
  };
}

function TagChip({ p }: { p: PostView }) {
  if (!p.tag_name) return null;
  const I = TAG_ICON[p.tag_type];
  const chip = (
    <span className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line px-3 text-caption font-medium text-ink-primary">
      <I size={14} strokeWidth={1.75} className="text-sea" aria-hidden />
      <span className="sr-only">{TAG_LABEL[p.tag_type]}:</span> {p.tag_name}
    </span>
  );
  const hit = "-my-1.5 inline-flex min-h-11 items-center";
  if (p.tag_type === "market" && p.tag_ref)
    return (
      <Link href={`/market/${p.tag_ref}`} className={hit} aria-label={`${p.tag_name} 장날 보기`}>
        {chip}
      </Link>
    );
  if (p.tag_type === "place")
    return (
      <a href={placeSearchUrl(p.tag_name)} target="_blank" rel="noopener noreferrer" className={hit} aria-label={`${p.tag_name} 카카오맵에서 찾기(새 창)`}>
        {chip}
      </a>
    );
  return chip;
}

/** 좋아요(하트): 누르면 바로 바뀌고 서버에 저장, 실패하면 되돌린다. likeable이 아니면 개수만 보인다. */
function LikeButton({ p, me, likeable, online }: { p: PostView; me: string | null; likeable: boolean; online: boolean }) {
  const [liked, setLiked] = useState(p.liked);
  const [count, setCount] = useState(p.likes ?? 0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (p.likes === null || p.visibility !== "public") return null;
  if (!likeable)
    return count > 0 ? (
      <span className="inline-flex min-h-11 items-center gap-1 px-2 text-caption text-ink-secondary">
        <Heart size={16} strokeWidth={1.75} aria-hidden /> 좋아요 <span className="font-num">{count}</span>
      </span>
    ) : null;

  async function toggle() {
    if (!me) return setMsg("로그인하면 좋아요를 누를 수 있어요.");
    if (!online) return setMsg("인터넷에 연결되면 누를 수 있어요.");
    const sb = supabase();
    if (!sb || busy) return;
    const next = !liked;
    setBusy(true);
    setMsg(null);
    setLiked(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    const { error } = next
      ? await sb.from("post_likes").insert({ post_id: p.id })
      : await sb.from("post_likes").delete().eq("post_id", p.id).eq("user_id", me);
    // 이미 눌러 둔 글(다른 기기)이면 겹침 오류(23505) → 눌린 상태로 두면 된다
    if (error && !(next && error.code === "23505")) {
      setLiked(!next);
      setCount((c) => Math.max(0, c + (next ? -1 : 1)));
      setMsg(friendlyError(error, !navigator.onLine));
    }
    setBusy(false);
  }

  return (
    <span className="inline-flex flex-wrap items-center">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={liked}
        aria-label={`좋아요 ${count}개${liked ? ", 내가 누름" : ""}`}
        className={`inline-flex min-h-11 min-w-11 items-center gap-1 px-2 text-caption font-medium motion-safe:transition-transform active:scale-95 ${liked ? "text-citrus-ink" : "text-ink-secondary"}`}
      >
        <Heart size={18} strokeWidth={1.75} className={liked ? "fill-citrus text-citrus-ink" : ""} aria-hidden />
        좋아요 <span className="font-num">{count}</span>
      </button>
      {msg && (
        <span role="status" className="px-1 text-caption text-ink-secondary">
          {msg}
        </span>
      )}
    </span>
  );
}

function Photos({ p }: { p: PostView }) {
  const urls = usePhotoUrls(p.photos);
  const [i, setI] = useState(0);
  const [big, setBig] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  if (!p.photos.length) return null;
  return (
    <div className="relative mt-3">
      <div
        ref={box}
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-r16 bg-bg-sunken"
        aria-label={`사진 ${p.photos.length}장`}
        tabIndex={p.photos.length > 1 ? 0 : undefined}
      >
        {urls.map((u, k) => (
          <div key={k} className="aspect-[4/3] w-full shrink-0 snap-center">
            {u ? (
              <button type="button" onClick={() => setBig(k)} aria-label={`${p.alts[k] || `사진 ${k + 1}`} 크게 보기`} className="block h-full w-full">
                {/* eslint-disable-next-line @next/next/no-img-element -- 서명된 임시 주소·예시 사진을 그대로 보여 준다 */}
                <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <SpinRing size={20} />
                <span className="sr-only">사진 불러오는 중</span>
              </div>
            )}
          </div>
        ))}
      </div>
      {p.photos.length > 1 && (
        <span className="absolute top-2 right-2 rounded-full bg-ink-primary/70 px-2 py-0.5 font-num text-label text-on-deep" aria-hidden>
          {i + 1}/{p.photos.length}
        </span>
      )}
      {big !== null && <Lightbox urls={urls} alts={p.alts} start={big} onClose={() => setBig(null)} />}
    </div>
  );
}

export function PostCard({
  p,
  me,
  canAct,
  onEdit,
  onDeleted,
  onReport,
  onTag,
  likeable = false,
}: {
  p: PostView;
  me: string | null;
  canAct: boolean;
  onEdit?: () => void;
  onDeleted?: () => void;
  onReport?: () => void;
  /** 태그를 누르면 그 태그로 검색(커뮤니티 목록에서만) */
  onTag?: (tag: string) => void;
  /** 좋아요를 누를 수 있는 곳(커뮤니티 목록). 아니면 개수만 */
  likeable?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const mine = !!me && p.user_id === me;

  async function remove() {
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.from("posts").delete().eq("id", p.id);
    if (!error) await removePhotos(sb, p.photos).catch(() => {});
    setBusy(false);
    if (error) setErr(friendlyError(error, !navigator.onLine));
    else onDeleted?.();
  }

  const meta = [p.sample ? "예시 글" : p.created_at ? timeAgo(p.created_at, now) : null, p.visited_on ? `${Number(p.visited_on.slice(5, 7))}월 ${Number(p.visited_on.slice(8, 10))}일 다녀옴` : null, p.edited ? "고침" : null].filter(Boolean).join(" · ");

  return (
    <article className="rounded-r20 bg-bg-raised px-4 py-4 shadow-card" aria-label={`${p.nickname}님의 ${TAG_LABEL[p.tag_type]} 글`}>
      <header className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-body font-semibold ${p.sample ? "bg-citrus-soft text-citrus-ink" : "bg-sea-soft text-sea"}`} aria-hidden>
          {p.nickname.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink-primary">
            <span className="truncate">{p.nickname}</span>
            {mine && <span className="text-caption font-normal text-ink-secondary">(나)</span>}
            {p.career && <Chip tone="sea">{p.career}</Chip>}
            {p.sample && <Chip tone="citrus">예시</Chip>}
            {p.visibility === "private" && (
              <Chip tone="neutral">
                <Lock size={12} strokeWidth={2} aria-hidden /> 나만 보기
              </Chip>
            )}
            {p.hidden && <Chip tone="warn">신고로 숨겨짐</Chip>}
          </p>
          <p className="text-caption text-ink-secondary">
            {TAG_LABEL[p.tag_type]}
            {meta && ` · ${meta}`}
          </p>
        </div>
      </header>

      <p className="mt-3 text-body break-words whitespace-pre-line text-ink-primary">
        {splitBody(p.body).map((part, i) =>
          !part.tag ? (
            part.text
          ) : onTag ? (
            <button key={i} type="button" onClick={() => onTag(part.tag!)} className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-sea underline-offset-2 hover:underline" aria-label={`${part.text} 태그로 검색`}>
              {part.text}
            </button>
          ) : (
            <span key={i} className="font-medium text-sea">
              {part.text}
            </span>
          ),
        )}
      </p>
      <Photos p={p} />
      {p.credits && (
        <p className="mt-1 text-label text-ink-secondary">
          사진:{" "}
          {p.credits.map((c, k) => (
            <span key={k}>
              {k > 0 && ", "}
              <a href={c.source_url} target="_blank" rel="noopener noreferrer" className="underline">
                {c.author}
              </a>{" "}
              ·{" "}
              <a href={c.license_url} target="_blank" rel="noopener noreferrer" className="underline">
                {c.license}
              </a>
            </span>
          ))}{" "}
          (위키미디어 공용, 크기 줄임)
        </p>
      )}
      {p.tag_name && (
        <div className="mt-3">
          <TagChip p={p} />
        </div>
      )}

      {err && (
        <p role="alert" className="mt-2 text-caption text-risk">
          {err}
        </p>
      )}
      {!p.sample && (mine || onReport || (p.likes !== null && p.visibility === "public")) && (
        <div className="mt-2 -mb-2 flex flex-wrap items-center gap-1 border-t border-line pt-1">
          <LikeButton p={p} me={me} likeable={likeable} online={canAct || !me} />
          {mine && !confirm && (
            <>
              <button type="button" disabled={!canAct} onClick={onEdit} className="inline-flex min-h-11 items-center gap-1 px-2 text-caption font-medium text-sea disabled:opacity-50">
                <Pencil size={14} strokeWidth={1.75} aria-hidden /> 고치기
              </button>
              <button type="button" disabled={!canAct} onClick={() => setConfirm(true)} className="inline-flex min-h-11 items-center gap-1 px-2 text-caption font-medium text-risk disabled:opacity-50">
                <Trash2 size={14} strokeWidth={1.75} aria-hidden /> 지우기
              </button>
            </>
          )}
          {mine && confirm && (
            <span className="flex flex-wrap items-center gap-1" role="group" aria-label="지우기 확인">
              <span className="text-caption text-ink-primary">이 글{p.photos.length ? "과 사진" : ""}을 지울까요? 되돌릴 수 없어요.</span>
              <button type="button" onClick={remove} disabled={busy} className="inline-flex min-h-11 items-center gap-1 px-2 text-caption font-medium text-risk">
                {busy && <SpinRing size={14} />} 지우기
              </button>
              <button type="button" onClick={() => setConfirm(false)} className="min-h-11 px-2 text-caption text-ink-secondary">
                취소
              </button>
            </span>
          )}
          {!mine && onReport && (
            <button type="button" disabled={!canAct} onClick={onReport} className="ml-auto inline-flex min-h-11 items-center gap-1 px-2 text-caption text-ink-secondary disabled:opacity-50">
              <Flag size={14} strokeWidth={1.75} aria-hidden /> 신고
            </button>
          )}
        </div>
      )}
    </article>
  );
}
