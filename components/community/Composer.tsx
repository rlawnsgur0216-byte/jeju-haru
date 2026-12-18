"use client";
// 글쓰기·고치기 창: 종류(일상·행사·오일장·장소), 사진 최대 4장, 글, 다녀온 날, 제주살이 경력 붙이기(선택), 공개/나만 보기.
// 경력은 입도일(기기에만 저장)로 "제주살이 3개월째" 같은 대략 문구만 만들어 글과 함께 올린다. 기본은 붙이지 않음.
// 사진은 고르는 순간 기기에서 줄이고 위치정보를 지운다(photos.ts). 올리기를 눌러야 서버에 올라간다.
import { SUGGESTED_TAGS, extractTags, insertTag, typingTag } from "@/lib/community/hashtags";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Lock, Globe, X } from "lucide-react";
import Link from "next/link";
import { careerLabel } from "@/lib/stay";
import { useStay } from "../useStay";
import { marketData } from "@/lib/markets";
import { supabase } from "@/lib/community/client";
import { LIMIT, POST_SELECT, TAG_LABEL, friendlyError, validatePost, type Post, type PostInput, type TagType, type Visibility } from "@/lib/community/posts";
import { SpinRing } from "../ui";
import { useEvents } from "../hooks";
import { Sheet } from "./Sheet";
import { photoError, removePhotos, shrinkPhoto, uploadPhotos, usePhotoUrls } from "./photos";

type NewPhoto = { blob: Blob; url: string };

export function Composer({ edit, uid, today, onClose, onSaved }: { edit: Post | null; uid: string; today: string; onClose: () => void; onSaved: (p: Post, isNew: boolean) => void }) {
  const [tagType, setTagType] = useState<TagType>(edit?.tag_type ?? "free");
  const ev = useEvents(tagType === "event");
  const [eventId, setEventId] = useState(edit?.tag_type === "event" ? (edit.tag_ref ?? "") : "");
  const [marketId, setMarketId] = useState(edit?.tag_type === "market" ? (edit.tag_ref ?? "") : "");
  const [place, setPlace] = useState(edit?.tag_type === "place" ? (edit.tag_name ?? "") : "");
  const [body, setBody] = useState(edit?.body ?? "");
  const [visited, setVisited] = useState(edit?.visited_on ?? "");
  const [visibility, setVisibility] = useState<Visibility>(edit?.visibility ?? "public");
  const { stay } = useStay();
  // 고칠 때는 처음 붙인 문구를 그대로 두고, 새로 붙일 때는 오늘 기준으로 만든다
  const career = edit?.jeju_career ?? careerLabel(stay.arrive, today);
  const [showCareer, setShowCareer] = useState(!!edit?.jeju_career);
  const [kept, setKept] = useState<string[]>(edit?.photos ?? []);
  const [added, setAdded] = useState<NewPhoto[]>([]);
  const [reading, setReading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(edit?.body.length ?? 0);
  const typing = typingTag(body, cursor);
  const used = extractTags(body);
  const tagIdeas = SUGGESTED_TAGS.filter((t) => !used.includes(t) && (typing === null || (typing !== t && t.startsWith(typing))));
  function addTag(tag: string) {
    const next = insertTag(body, cursor, tag);
    if (next.body.length > LIMIT.body) return;
    setBody(next.body);
    setCursor(next.cursor);
    requestAnimationFrame(() => {
      bodyRef.current?.focus();
      bodyRef.current?.setSelectionRange(next.cursor, next.cursor);
    });
  }
  const keptUrls = usePhotoUrls(kept);

  // 미리보기 주소 정리
  const addedRef = useRef(added);
  addedRef.current = added;
  useEffect(() => () => addedRef.current.forEach((a) => URL.revokeObjectURL(a.url)), []);

  const events = ev.data?.mode === "live" ? ev.data.events : [];
  const eventOptions = events.map((e) => ({ id: e.id, name: e.title }));
  if (edit?.tag_type === "event" && edit.tag_ref && !eventOptions.some((e) => e.id === edit.tag_ref)) eventOptions.unshift({ id: edit.tag_ref, name: edit.tag_name ?? "" });
  const markets = marketData.markets;
  const room = LIMIT.photos - kept.length - added.length;

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setErr(null);
    setReading(true);
    const next: NewPhoto[] = [];
    try {
      for (const f of Array.from(files).slice(0, room)) {
        const blob = await shrinkPhoto(f);
        next.push({ blob, url: URL.createObjectURL(blob) });
      }
      if (files.length > room) setErr(`사진은 ${LIMIT.photos}장까지라 ${room}장만 넣었어요.`);
    } catch (e) {
      setErr(photoError(e));
    } finally {
      setAdded((a) => [...a, ...next]);
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function input(photos: string[]): PostInput {
    const base = { body, visited_on: visited || null, visibility, photos, jeju_career: showCareer && career ? career : null };
    if (tagType === "event") return { ...base, tag_type: "event", tag_ref: eventId || null, tag_name: eventOptions.find((e) => e.id === eventId)?.name.slice(0, LIMIT.tagName) ?? "" };
    if (tagType === "market") return { ...base, tag_type: "market", tag_ref: marketId || null, tag_name: markets.find((m) => m.id === marketId)?.name ?? "" };
    if (tagType === "place") return { ...base, tag_type: "place", tag_ref: null, tag_name: place.trim() };
    return { ...base, tag_type: "free", tag_ref: null, tag_name: null };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    // 사진 수까지 포함해 먼저 검사(아직 올리지 않은 사진은 자리표시로 센다)
    const bad = validatePost(input([...kept, ...added.map(() => "new")]), today);
    if (bad) return setErr(bad);
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    setErr(null);
    let uploaded: string[] = [];
    try {
      uploaded = await uploadPhotos(sb, uid, added.map((a) => a.blob));
    } catch (e2) {
      setBusy(false);
      return setErr(friendlyError(e2 as { message?: string }, !navigator.onLine));
    }
    const data = input([...kept, ...uploaded]);
    const clean: PostInput = { ...data, body: data.body.trim() };
    // 경력을 안 붙였고 원래도 없던 글이면 그 칸은 보내지 않는다(경력 열 SQL을 적용하기 전에도 그대로 올라가게)
    if (!clean.jeju_career && !edit?.jeju_career) delete clean.jeju_career;
    const send = (row: PostInput) => (edit ? sb.from("posts").update(row).eq("id", edit.id).select(POST_SELECT).single() : sb.from("posts").insert(row).select(POST_SELECT).single());
    let res = await send(clean);
    // 서버에 경력 칸이 아직 없으면(004 SQL 적용 전) 경력만 빼고 다시 올린다
    if (res.error && "jeju_career" in clean && /jeju_career/.test(res.error.message ?? "")) {
      const { jeju_career: _skip, ...rest } = clean;
      void _skip;
      res = await send(rest);
    }
    if (res.error) {
      await removePhotos(sb, uploaded).catch(() => {});
      setBusy(false);
      return setErr(friendlyError(res.error, !navigator.onLine));
    }
    // 고칠 때 뺀 사진은 저장소에서도 지운다
    if (edit) await removePhotos(sb, edit.photos.filter((p) => !kept.includes(p))).catch(() => {});
    setBusy(false);
    onSaved(res.data as unknown as Post, !edit);
  }

  const field = "mt-1 w-full rounded-r12 border border-line bg-bg-base px-3 text-body text-ink-primary outline-none focus:border-sea";
  return (
    <Sheet title={edit ? "글 고치기" : "내 기록 남기기"} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <fieldset>
          <legend className="text-caption font-medium text-ink-secondary">어떤 글인가요?</legend>
          <div className="mt-1 grid grid-cols-4 gap-2">
            {(["free", "event", "market", "place"] as TagType[]).map((t) => (
              <label key={t} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-r12 border text-body has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sea ${tagType === t ? "border-sea bg-sea-soft font-medium text-sea" : "border-line text-ink-secondary"}`}>
                <input type="radio" name="tag" value={t} checked={tagType === t} onChange={() => setTagType(t)} className="sr-only" />
                {TAG_LABEL[t]}
              </label>
            ))}
          </div>
        </fieldset>

        {tagType !== "free" && (
          <div className="mt-3">
            {tagType === "event" && (
              <label className="block text-caption font-medium text-ink-secondary">
                행사 고르기
                <select value={eventId} onChange={(e) => setEventId(e.target.value)} className={`${field} h-11`}>
                  <option value="">{ev.status === "loading" ? "행사 불러오는 중…" : eventOptions.length ? "행사를 골라 주세요" : "지금 고를 수 있는 행사가 없어요(장소로 적어 주세요)"}</option>
                  {eventOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block font-normal">지금 열리는 행사와 앞으로 60일 행사예요. 목록에 없으면 &lsquo;장소&rsquo;로 적어 주세요.</span>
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
        )}

        <div className="mt-3">
          <p className="text-caption font-medium text-ink-secondary">
            사진 <span className="font-num font-normal">{kept.length + added.length}/{LIMIT.photos}</span>
          </p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {kept.map((p, k) => (
              <li key={p} className="relative h-20 w-20 overflow-hidden rounded-r12 bg-bg-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element -- 서명된 임시 주소 미리보기 */}
                {keptUrls[k] ? <img src={keptUrls[k]!} alt={`올린 사진 ${k + 1}`} className="h-full w-full object-cover" /> : null}
                <RemoveBtn label={`올린 사진 ${k + 1} 빼기`} onClick={() => setKept((x) => x.filter((y) => y !== p))} />
              </li>
            ))}
            {added.map((a, k) => (
              <li key={a.url} className="relative h-20 w-20 overflow-hidden rounded-r12 bg-bg-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element -- 기기 안 미리보기 */}
                <img src={a.url} alt={`새 사진 ${k + 1}`} className="h-full w-full object-cover" />
                <RemoveBtn
                  label={`새 사진 ${k + 1} 빼기`}
                  onClick={() => {
                    URL.revokeObjectURL(a.url);
                    setAdded((x) => x.filter((y) => y !== a));
                  }}
                />
              </li>
            ))}
            {room > 0 && (
              <li>
                <label className={`flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-r12 border border-dashed border-line text-label text-sea has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sea ${reading ? "opacity-60" : ""}`}>
                  {reading ? <SpinRing size={20} /> : <ImagePlus size={22} strokeWidth={1.75} aria-hidden />}
                  사진 추가
                  <input ref={fileRef} type="file" accept="image/*" multiple disabled={reading} onChange={(e) => void pick(e.target.files)} className="sr-only" />
                </label>
              </li>
            )}
          </ul>
          <span className="mt-1 block text-caption text-ink-secondary">사진 속 위치정보는 지우고, 크기를 줄여서 올려요. 사람 얼굴·차 번호판이 보이면 빼 주세요.</span>
        </div>

        <label className="mt-3 block text-caption font-medium text-ink-secondary">
          글
          <textarea
            ref={bodyRef}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setCursor(e.target.selectionStart ?? e.target.value.length);
            }}
            onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? 0)}
            maxLength={LIMIT.body}
            rows={5}
            placeholder="어땠나요? 가기 좋은 시간, 주차, 아이와 가도 되는지 등 자유롭게 적어 주세요. #오름 처럼 #을 붙이면 태그가 돼요"
            className={`${field} resize-none py-2`}
          />
          <span className={`mt-1 block text-right font-num font-normal ${body.length >= LIMIT.body ? "text-risk" : ""}`} aria-live="polite">
            {body.length}/{LIMIT.body}
          </span>
        </label>
        <div className="mt-1">
          <p id="tag-help" className="text-caption font-medium text-ink-secondary">
            {typing !== null ? (typing ? `'#${typing}'로 시작하는 태그` : "태그 고르기") : "태그 추가"}
            <span className="font-normal"> · 커뮤니티에서 태그로 검색할 수 있어요</span>
          </p>
          {tagIdeas.length > 0 ? (
            <div role="group" aria-describedby="tag-help" className="no-scrollbar -mx-5 mt-1 flex gap-2 overflow-x-auto px-5 pb-1">
              {tagIdeas.map((t) => (
                <button key={t} type="button" onClick={() => addTag(t)} className="min-h-11 shrink-0 rounded-full border border-line bg-bg-raised px-3 text-body text-sea">
                  #{t}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-caption text-ink-secondary">{typing ? "새 태그예요. 띄어쓰기 전까지가 태그가 돼요." : "추천 태그를 모두 넣었어요."}</p>
          )}
          {used.length > 0 && <p className="mt-1 text-caption text-ink-secondary">넣은 태그: {used.map((t) => `#${t}`).join(" ")}</p>}
        </div>

        <label className="mt-1 block text-caption font-medium text-ink-secondary">
          다녀온 날(선택)
          <input type="date" value={visited} max={today} onChange={(e) => setVisited(e.target.value)} className={`${field} h-11`} />
        </label>

        <div className="mt-3">
          <p className="text-caption font-medium text-ink-secondary">제주살이 경력</p>
          {career ? (
            <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 rounded-r12 border border-line px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sea">
              <input type="checkbox" checked={showCareer} onChange={(e) => setShowCareer(e.target.checked)} className="h-5 w-5 shrink-0 accent-sea" />
              <span className="flex-1 text-body text-ink-primary">
                닉네임 옆에 <span className="font-medium text-sea">{career}</span> 보이기
              </span>
            </label>
          ) : (
            <p className="mt-1 text-caption text-ink-secondary">
              <Link href="/me#stay" className="inline-flex min-h-11 items-center font-medium text-sea underline">
                내 정보에서 입도일을 넣으면
              </Link>{" "}
              &lsquo;제주살이 3개월째&rsquo;처럼 경력을 붙일 수 있어요.
            </p>
          )}
          <span className="mt-1 block text-caption text-ink-secondary">{showCareer ? "정확한 입도일은 올라가지 않고, 이 문구만 글과 함께 보여요." : "숨김: 경력은 올라가지 않아요."}</span>
        </div>

        <fieldset className="mt-3">
          <legend className="text-caption font-medium text-ink-secondary">누구에게 보일까요?</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(
              [
                { id: "public", label: "모두에게 공유", icon: Globe, note: "커뮤니티에 보여요" },
                { id: "private", label: "나만 보기", icon: Lock, note: "내 정보에서만 보여요" },
              ] as const
            ).map((o) => (
              <label key={o.id} className={`flex min-h-14 cursor-pointer flex-col justify-center rounded-r12 border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sea ${visibility === o.id ? "border-sea bg-sea-soft" : "border-line"}`}>
                <input type="radio" name="vis" value={o.id} checked={visibility === o.id} onChange={() => setVisibility(o.id)} className="sr-only" />
                <span className={`flex items-center gap-1.5 text-body ${visibility === o.id ? "font-medium text-sea" : "text-ink-primary"}`}>
                  <o.icon size={16} strokeWidth={1.75} aria-hidden /> {o.label}
                </span>
                <span className="text-label text-ink-secondary">{o.note}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <p className="mt-3 text-caption text-ink-secondary">전화번호·주소 같은 개인정보와 광고는 올리지 말아 주세요.</p>
        {err && (
          <p role="alert" className="mt-2 text-caption text-risk">
            {err}
          </p>
        )}
        <button type="submit" disabled={busy || reading} className="mt-3 mb-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-r16 bg-sea text-body font-medium text-on-brand disabled:opacity-60">
          {busy && <SpinRing size={20} tone="deep" />} {edit ? "고친 내용 저장" : visibility === "public" ? "올리고 공유하기" : "나만 보기로 저장"}
        </button>
      </form>
    </Sheet>
  );
}

function RemoveBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="absolute top-0 right-0 flex h-11 w-11 items-start justify-end p-1">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink-primary/70 text-on-deep">
        <X size={14} strokeWidth={2} aria-hidden />
      </span>
    </button>
  );
}
