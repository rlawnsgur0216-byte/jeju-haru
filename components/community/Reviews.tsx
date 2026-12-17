"use client";
// 행사 탭 '후기': 다녀온 행사·오일장·장소 추천. 읽기는 누구나, 쓰기는 카카오 로그인 뒤.
// 저장하는 것: 닉네임, 글, 고른 행사·장터 번호와 이름, 직접 적은 장소 이름, 다녀온 날. 위치·좌표·사진은 저장하지 않는다.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Flag, MapPin, PartyPopper, PenLine, ShoppingBasket, Store, UserRound } from "lucide-react";
import type { JejuEvent } from "@/lib/events/types";
import { marketData } from "@/lib/markets";
import { supabase } from "@/lib/community/client";
import {
  LIMIT,
  POST_SELECT,
  REPORT_REASONS,
  TAG_LABEL,
  friendlyError,
  placeSearchUrl,
  timeAgo,
  validatePost,
  type Post,
  type PostInput,
  type ReportReason,
  type TagType,
} from "@/lib/community/posts";
import { Card, Chip, EmptyState, ErrorState, LoadingBlock, Notice, SpinRing } from "../ui";
import { useOnline } from "../hooks";
import { Sheet } from "./Sheet";
import { signInWithKakao, useAuth } from "./useAuth";

type Filter = "all" | TagType;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "event", label: "행사" },
  { id: "market", label: "오일장" },
  { id: "place", label: "장소" },
];
const TAG_ICON = { event: PartyPopper, market: ShoppingBasket, place: MapPin } as const;

type ListState = { status: "loading" } | { status: "error"; error: string } | { status: "ok"; posts: Post[] };

export function Reviews({ events, today, loginError }: { events: JejuEvent[]; today: string; loginError: string | null }) {
  const online = useOnline();
  const { state: auth } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [compose, setCompose] = useState<{ edit: Post | null } | null>(null);
  const [reporting, setReporting] = useState<Post | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [loginMsg, setLoginMsg] = useState<string | null>(loginError ? `로그인하지 못했어요: ${loginError}` : null);
  const [loggingIn, setLoggingIn] = useState(false);
  const me = auth.status === "signedIn" ? auth.user.id : null;

  const load = useCallback(async () => {
    const sb = supabase();
    if (!sb) return;
    setList({ status: "loading" });
    let q = sb.from("posts").select(POST_SELECT).order("created_at", { ascending: false }).limit(50);
    if (filter !== "all") q = q.eq("tag_type", filter);
    const { data, error } = await q;
    if (error) setList({ status: "error", error: friendlyError(error, !navigator.onLine) });
    else setList({ status: "ok", posts: (data ?? []) as unknown as Post[] });
  }, [filter]);

  // 필터가 바뀌거나 로그인 상태가 바뀌면(내 숨겨진 글 보이기) 다시 읽는다
  useEffect(() => {
    if (auth.status === "loading" || auth.status === "off") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버에서 목록을 읽어 오는 효과
    void load();
  }, [load, auth.status, me]);

  if (auth.status === "off") {
    return (
      <Card className="mt-3">
        <EmptyState title="후기 기능을 준비하고 있어요" body="이 버전에는 후기 서버가 연결되어 있지 않아요. 행사 목록은 위의 '행사'에서 볼 수 있어요." />
      </Card>
    );
  }

  async function login() {
    setLoggingIn(true);
    const err = await signInWithKakao("/events?tab=reviews");
    if (err) {
      setLoginMsg(err);
      setLoggingIn(false);
    }
  }

  function upsertLocal(p: Post) {
    setList((s) => (s.status !== "ok" ? s : { status: "ok", posts: [p, ...s.posts.filter((x) => x.id !== p.id)] }));
  }
  function removeLocal(id: string) {
    setList((s) => (s.status !== "ok" ? s : { status: "ok", posts: s.posts.filter((x) => x.id !== id) }));
  }

  return (
    <div className="mt-3">
      {loginMsg && (
        <div className="mb-2">
          <Notice tone="risk">{loginMsg}</Notice>
        </div>
      )}
      {flash && (
        <div className="mb-2">
          <Notice tone="sea">{flash}</Notice>
        </div>
      )}
      {!online && (
        <div className="mb-2">
          <Notice>오프라인이에요. 글쓰기·고치기·신고는 인터넷이 연결되면 할 수 있어요.</Notice>
        </div>
      )}

      <Card className="px-5 py-4">
        {auth.status === "signedIn" ? (
          <div className="flex items-center gap-3">
            <Link href="/me" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-body text-ink-secondary">
              <UserRound size={20} strokeWidth={1.75} className="shrink-0 text-sea" aria-hidden />
              <span className="truncate">
                <span className="font-medium text-ink-primary">{auth.nickname ?? "제주 손님"}</span> 님 · 내 정보
              </span>
            </Link>
            <button
              type="button"
              disabled={!online}
              onClick={() => setCompose({ edit: null })}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-sea px-4 text-body font-medium text-on-brand disabled:opacity-50"
            >
              <PenLine size={18} strokeWidth={1.75} aria-hidden /> 추천 쓰기
            </button>
          </div>
        ) : (
          <div>
            <p className="text-body text-ink-primary">다녀온 행사·오일장·장소를 추천해 주세요.</p>
            <p className="mt-1 text-caption text-ink-secondary">글쓰기는 카카오 로그인 뒤에 할 수 있어요. 글에는 닉네임만 보여요. 이메일·사진 제공은 선택이고, 위치는 저장하지 않아요.</p>
            <button
              type="button"
              onClick={login}
              disabled={auth.status === "loading" || loggingIn || !online}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-r16 bg-citrus-soft px-4 text-body font-medium text-citrus-ink disabled:opacity-60"
            >
              {loggingIn ? <SpinRing size={20} /> : null} 카카오로 로그인
            </button>
            <p className="mt-2 text-caption text-ink-secondary">
              로그인하면 <Link href="/privacy" className="text-sea underline">개인정보 처리방침</Link>에 동의하는 것으로 봐요.
            </p>
          </div>
        )}
      </Card>

      <div role="group" aria-label="후기 종류" className="mt-3 flex gap-2 overflow-x-auto">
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

      <Card className="mt-3 px-5 py-2" aria-labelledby="rv-title">
        <h2 id="rv-title" className="sr-only">
          추천 목록
        </h2>
        {list.status === "loading" && <LoadingBlock label="추천 글 불러오는 중…" className="my-3 h-[160px] rounded-r16" />}
        {list.status === "error" && <ErrorState title="추천 글을 불러오지 못했어요" body={list.error} onRetry={load} />}
        {list.status === "ok" && list.posts.length === 0 && (
          <EmptyState title="아직 추천 글이 없어요" body={filter === "all" ? "다녀온 곳의 첫 추천을 남겨 보세요." : `${TAG_LABEL[filter]} 추천이 아직 없어요.`} />
        )}
        {list.status === "ok" && list.posts.length > 0 && (
          <ul className="divide-y divide-line">
            {list.posts.map((p) => (
              <li key={p.id}>
                <PostItem
                  p={p}
                  mine={p.user_id === me}
                  canAct={online && auth.status === "signedIn"}
                  signedIn={auth.status === "signedIn"}
                  onEdit={() => setCompose({ edit: p })}
                  onDeleted={() => {
                    removeLocal(p.id);
                    setFlash("글을 지웠어요.");
                  }}
                  onReport={() => setReporting(p)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-2 px-1 text-caption text-ink-secondary">
        추천 글은 사용자가 쓴 개인 경험이에요. 운영 시간·요금은 공식 안내로 확인해 주세요. 신고가 3건 모이면 글이 자동으로 숨겨져요.
      </p>

      {compose && (
        <Composer
          edit={compose.edit}
          events={events}
          today={today}
          onClose={() => setCompose(null)}
          onSaved={(p, isNew) => {
            upsertLocal(p);
            setCompose(null);
            setFlash(isNew ? "추천을 올렸어요. 고맙습니다!" : "글을 고쳤어요.");
          }}
        />
      )}
      {reporting && (
        <ReportSheet
          post={reporting}
          onClose={() => setReporting(null)}
          onDone={() => {
            setReporting(null);
            setFlash("신고했어요. 확인해 볼게요.");
          }}
        />
      )}
    </div>
  );
}

function TagChip({ p }: { p: Post }) {
  const I = p.tag_type === "market" ? Store : TAG_ICON[p.tag_type];
  const inner = (
    <>
      <I size={14} strokeWidth={1.75} aria-hidden />
      <span className="sr-only">{TAG_LABEL[p.tag_type]}:</span> {p.tag_name}
    </>
  );
  const chip = <span className="inline-flex min-h-8 items-center gap-1 rounded-full bg-sea-soft px-2.5 text-caption font-medium text-sea">{inner}</span>;
  // 누르는 칩은 겉을 44px로(터치 영역), 보이는 칩은 작게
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

function PostItem({ p, mine, canAct, signedIn, onEdit, onDeleted, onReport }: { p: Post; mine: boolean; canAct: boolean; signedIn: boolean; onEdit: () => void; onDeleted: () => void; onReport: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  async function remove() {
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.from("posts").delete().eq("id", p.id);
    setBusy(false);
    if (error) setErr(friendlyError(error, !navigator.onLine));
    else onDeleted();
  }

  return (
    <article className="py-4">
      <div className="flex flex-wrap items-center gap-2">
        <TagChip p={p} />
        {p.hidden && <Chip tone="warn">신고가 모여 숨겨짐(나만 보여요)</Chip>}
      </div>
      <p className="mt-2 whitespace-pre-line break-words text-body text-ink-primary">{p.body}</p>
      <p className="mt-2 text-caption text-ink-secondary">
        {p.author?.nickname ?? "알 수 없음"}
        {mine && " (나)"} · {timeAgo(p.created_at, now)}
        {p.visited_on && ` · ${Number(p.visited_on.slice(5, 7))}월 ${Number(p.visited_on.slice(8, 10))}일 다녀옴`}
        {p.updated_at !== p.created_at && new Date(p.updated_at).getTime() - new Date(p.created_at).getTime() > 1000 && " · 고침"}
      </p>
      {err && <p role="alert" className="mt-1 text-caption text-risk">{err}</p>}
      <div className="mt-1 flex flex-wrap gap-1">
        {mine && !confirm && (
          <>
            <button type="button" disabled={!canAct} onClick={onEdit} className="min-h-11 px-2 text-caption font-medium text-sea disabled:opacity-50">
              고치기
            </button>
            <button type="button" disabled={!canAct} onClick={() => setConfirm(true)} className="min-h-11 px-2 text-caption font-medium text-risk disabled:opacity-50">
              지우기
            </button>
          </>
        )}
        {mine && confirm && (
          <span className="flex flex-wrap items-center gap-1" role="group" aria-label="지우기 확인">
            <span className="text-caption text-ink-primary">이 글을 지울까요? 되돌릴 수 없어요.</span>
            <button type="button" onClick={remove} disabled={busy} className="inline-flex min-h-11 items-center gap-1 px-2 text-caption font-medium text-risk">
              {busy && <SpinRing size={14} />} 지우기
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="min-h-11 px-2 text-caption text-ink-secondary">
              취소
            </button>
          </span>
        )}
        {!mine && signedIn && (
          <button type="button" disabled={!canAct} onClick={onReport} className="inline-flex min-h-11 items-center gap-1 px-2 text-caption text-ink-secondary disabled:opacity-50">
            <Flag size={14} strokeWidth={1.75} aria-hidden /> 신고
          </button>
        )}
      </div>
    </article>
  );
}

function Composer({ edit, events, today, onClose, onSaved }: { edit: Post | null; events: JejuEvent[]; today: string; onClose: () => void; onSaved: (p: Post, isNew: boolean) => void }) {
  const [tagType, setTagType] = useState<TagType>(edit?.tag_type ?? "event");
  const [eventId, setEventId] = useState(edit?.tag_type === "event" ? (edit.tag_ref ?? "") : "");
  const [marketId, setMarketId] = useState(edit?.tag_type === "market" ? (edit.tag_ref ?? "") : "");
  const [place, setPlace] = useState(edit?.tag_type === "place" ? edit.tag_name : "");
  const [body, setBody] = useState(edit?.body ?? "");
  const [visited, setVisited] = useState(edit?.visited_on ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 고칠 때 원래 행사가 목록(앞으로 30일)에서 빠졌어도 고를 수 있게 남겨 둔다
  const eventOptions = [...events.map((e) => ({ id: e.id, name: e.title }))];
  if (edit?.tag_type === "event" && edit.tag_ref && !eventOptions.some((e) => e.id === edit.tag_ref)) eventOptions.unshift({ id: edit.tag_ref, name: edit.tag_name });
  const markets = marketData.markets;

  function input(): PostInput {
    if (tagType === "event") return { body, tag_type: "event", tag_ref: eventId || null, tag_name: eventOptions.find((e) => e.id === eventId)?.name.slice(0, LIMIT.tagName) ?? "", visited_on: visited || null };
    if (tagType === "market") return { body, tag_type: "market", tag_ref: marketId || null, tag_name: markets.find((m) => m.id === marketId)?.name ?? "", visited_on: visited || null };
    return { body, tag_type: "place", tag_ref: null, tag_name: place.trim(), visited_on: visited || null };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const data = input();
    const bad = validatePost(data, today);
    if (bad) return setErr(bad);
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    setErr(null);
    const clean = { ...data, body: data.body.trim() };
    const res = edit ? await sb.from("posts").update(clean).eq("id", edit.id).select(POST_SELECT).single() : await sb.from("posts").insert(clean).select(POST_SELECT).single();
    setBusy(false);
    if (res.error) return setErr(friendlyError(res.error, !navigator.onLine));
    onSaved(res.data as unknown as Post, !edit);
  }

  const field = "mt-1 w-full rounded-r12 border border-line bg-bg-base px-3 text-body text-ink-primary outline-none focus:border-sea";
  return (
    <Sheet title={edit ? "추천 고치기" : "다녀온 곳 추천하기"} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <fieldset>
          <legend className="text-caption font-medium text-ink-secondary">어디에 다녀왔나요?</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {(["event", "market", "place"] as TagType[]).map((t) => (
              <label key={t} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-r12 border text-body ${tagType === t ? "border-sea bg-sea-soft font-medium text-sea" : "border-line text-ink-secondary"}`}>
                <input type="radio" name="tag" value={t} checked={tagType === t} onChange={() => setTagType(t)} className="sr-only" />
                {TAG_LABEL[t]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-3">
          {tagType === "event" && (
            <label className="block text-caption font-medium text-ink-secondary">
              행사 고르기
              <select value={eventId} onChange={(e) => setEventId(e.target.value)} className={`${field} h-11`}>
                <option value="">{eventOptions.length ? "행사를 골라 주세요" : "지금 고를 수 있는 행사가 없어요(장소로 적어 주세요)"}</option>
                {eventOptions.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <span className="mt-1 block font-normal">지금 열리는 행사와 앞으로 30일 행사예요. 목록에 없으면 &lsquo;장소&rsquo;로 적어 주세요.</span>
            </label>
          )}
          {tagType === "market" && (
            <label className="block text-caption font-medium text-ink-secondary">
              오일장 고르기
              <select value={marketId} onChange={(e) => setMarketId(e.target.value)} className={`${field} h-11`}>
                <option value="">오일장을 골라 주세요</option>
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tagType === "place" && (
            <label className="block text-caption font-medium text-ink-secondary">
              장소 이름
              <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={LIMIT.tagName} placeholder="예: 협재 해변, 사려니숲길" className={`${field} h-11`} />
              <span className="mt-1 block font-normal">이름만 저장해요. 누르면 카카오맵에서 찾아 줘요.</span>
            </label>
          )}
        </div>

        <label className="mt-3 block text-caption font-medium text-ink-secondary">
          추천 글
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={LIMIT.body}
            rows={5}
            placeholder="무엇이 좋았나요? 가기 좋은 시간, 주차, 아이와 가도 되는지 등"
            className={`${field} resize-none py-2`}
          />
          <span className={`mt-1 block text-right font-num font-normal ${body.length >= LIMIT.body ? "text-risk" : ""}`} aria-live="polite">
            {body.length}/{LIMIT.body}
          </span>
        </label>

        <label className="mt-1 block text-caption font-medium text-ink-secondary">
          다녀온 날(선택)
          <input type="date" value={visited} max={today} onChange={(e) => setVisited(e.target.value)} className={`${field} h-11`} />
        </label>

        <p className="mt-3 text-caption text-ink-secondary">전화번호·주소 같은 개인정보와 광고는 올리지 말아 주세요.</p>
        {err && (
          <p role="alert" className="mt-2 text-caption text-risk">
            {err}
          </p>
        )}
        <button type="submit" disabled={busy} className="mt-3 mb-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-r16 bg-sea text-body font-medium text-on-brand disabled:opacity-60">
          {busy && <SpinRing size={20} tone="deep" />} {edit ? "고친 내용 저장" : "올리기"}
        </button>
      </form>
    </Sheet>
  );
}

function ReportSheet({ post, onClose, onDone }: { post: Post; onClose: () => void; onDone: () => void }) {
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
          &lsquo;{post.tag_name}&rsquo; 추천 글 · {post.author?.nickname ?? "알 수 없음"}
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
