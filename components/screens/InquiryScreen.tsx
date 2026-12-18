"use client";
// 문의하기: 로그인한 사람만. 종류·내용·사진(최대 3장)을 보내고, 내 문의와 답변을 본다.
// 사진은 기기에서 줄이고 위치정보를 지운 뒤 비공개 저장소(inquiry-photos)의 내 폴더에 올린다. 운영자만 대시보드에서 본다.
import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { supabase } from "@/lib/community/client";
import {
  INQUIRY_BUCKET,
  INQUIRY_CATEGORIES,
  INQUIRY_LIMIT,
  INQUIRY_SELECT,
  categoryLabel,
  inquiryError,
  validateInquiry,
  type Inquiry,
  type InquiryCategory,
} from "@/lib/community/inquiries";
import { BackLink } from "../BackLink";
import { Toast } from "../Toast";
import { Card, Chip, EmptyState, ErrorState, LoadingBlock, Notice, SpinRing } from "../ui";
import { useOnline } from "../hooks";
import { useAuth } from "../community/useAuth";
import { LoginCard } from "../community/Reviews";
import { photoError, removePhotos, shrinkPhoto, uploadPhotos, usePhotoUrls } from "../community/photos";

type NewPhoto = { blob: Blob; url: string };
type ListState = { status: "loading" } | { status: "error"; error: string } | { status: "ok"; items: Inquiry[] };

export function InquiryScreen() {
  const online = useOnline();
  const { state: auth } = useAuth();
  const uid = auth.status === "signedIn" ? auth.user.id : null;
  const [category, setCategory] = useState<InquiryCategory | "">("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<NewPhoto[]>([]);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState(0);
  const hideToast = useCallback(() => setToast(0), []);
  const [list, setList] = useState<ListState>({ status: "loading" });
  const fileRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const load = useCallback(async () => {
    const sb = supabase();
    if (!sb || !uid) return;
    setList({ status: "loading" });
    const { data, error } = await sb.from("inquiries").select(INQUIRY_SELECT).order("created_at", { ascending: false }).limit(30);
    if (error) setList({ status: "error", error: inquiryError(error, !navigator.onLine) });
    else setList({ status: "ok", items: (data ?? []) as Inquiry[] });
  }, [uid]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버에서 내 문의를 읽어 오는 효과
    void load();
  }, [load]);

  const room = INQUIRY_LIMIT.photos - photos.length;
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
      if (files.length > room) setErr(`사진은 ${INQUIRY_LIMIT.photos}장까지라 ${room}장만 넣었어요.`);
    } catch (e) {
      setErr(photoError(e));
    } finally {
      setPhotos((p) => [...p, ...next]);
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function send() {
    const sb = supabase();
    if (!sb || !uid) return;
    const bad = validateInquiry(category, body, photos.length);
    if (bad) return setErr(bad);
    setBusy(true);
    setErr(null);
    let paths: string[] = [];
    try {
      paths = await uploadPhotos(sb, uid, photos.map((p) => p.blob), INQUIRY_BUCKET);
      const { error } = await sb.from("inquiries").insert({ category, body: body.trim(), photos: paths });
      if (error) throw error;
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      setPhotos([]);
      setBody("");
      setCategory("");
      setToast(Date.now());
      void load();
    } catch (e) {
      if (paths.length) await removePhotos(sb, paths, INQUIRY_BUCKET).catch(() => {});
      setErr(inquiryError(e as { message?: string; code?: string }, !navigator.onLine));
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1 w-full rounded-r12 border border-line bg-bg-base px-3 text-body text-ink-primary outline-none focus:border-sea";

  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <div className="pt-3">
        <BackLink fallback="/me" />
      </div>
      <header className="pt-2 pb-3">
        <h1 className="text-title-m">문의하기</h1>
        <p className="text-caption text-ink-secondary">앱 오류, 틀린 정보, 신고, 개인정보 요청을 보내 주세요. 문의와 답변은 나와 운영자만 볼 수 있어요.</p>
      </header>

      {auth.status === "off" && <Notice>이 버전에는 서버가 연결되어 있지 않아 문의를 보낼 수 없어요.</Notice>}
      {auth.status === "loading" && <LoadingBlock label="로그인 확인 중…" className="h-[160px] rounded-r20" />}
      {auth.status === "signedOut" && <LoginCard next="/inquiry" message="문의는 로그인한 뒤에 보낼 수 있어요. 답변도 여기서 확인해요." />}

      {uid && (
        <>
          {toast > 0 && <Toast key={toast} message="문의가 등록됐어요" onDone={hideToast} />}
          {!online && (
            <div className="mb-3">
              <Notice>오프라인이에요. 인터넷이 연결되면 보낼 수 있어요.</Notice>
            </div>
          )}
          <Card className="p-4">
            <fieldset>
              <legend className="text-caption font-medium text-ink-secondary">문의 종류</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {INQUIRY_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={category === c.id}
                    onClick={() => setCategory(c.id)}
                    className={`min-h-11 rounded-full border px-4 text-body ${category === c.id ? "border-sea bg-sea-soft font-medium text-sea" : "border-line bg-bg-raised text-ink-secondary"}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="mt-3 block text-caption font-medium text-ink-secondary">
              내용
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={INQUIRY_LIMIT.body}
                rows={6}
                placeholder="어떤 화면에서 무엇이 어땠는지 적어 주세요. 전화번호·주소 같은 개인정보는 적지 않아도 돼요."
                className={`${field} resize-none py-2`}
              />
              <span className="mt-1 block text-right font-num font-normal" aria-live="polite">
                {body.length}/{INQUIRY_LIMIT.body}
              </span>
            </label>

            <div>
              <p className="text-caption font-medium text-ink-secondary">사진 첨부(선택, 최대 {INQUIRY_LIMIT.photos}장)</p>
              <ul className="mt-1 flex flex-wrap gap-2">
                {photos.map((p, i) => (
                  <li key={p.url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`첨부 사진 ${i + 1}`} className="h-20 w-20 rounded-r12 object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(p.url);
                        setPhotos((a) => a.filter((x) => x !== p));
                      }}
                      aria-label={`첨부 사진 ${i + 1} 빼기`}
                      className="absolute -top-2 -right-2 flex h-11 w-11 items-center justify-center"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-primary text-on-brand">
                        <X size={16} strokeWidth={2} aria-hidden />
                      </span>
                    </button>
                  </li>
                ))}
                {room > 0 && (
                  <li>
                    <label className={`flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-r12 border border-dashed border-line text-caption text-ink-secondary ${reading ? "opacity-50" : ""}`}>
                      {reading ? <SpinRing /> : <ImagePlus size={22} strokeWidth={1.75} aria-hidden />}
                      <span>{reading ? "줄이는 중" : "사진 추가"}</span>
                      <input ref={fileRef} type="file" accept="image/*" multiple disabled={reading} onChange={(e) => pick(e.target.files)} className="sr-only" />
                    </label>
                  </li>
                )}
              </ul>
              <span className="mt-1 block text-caption text-ink-secondary">화면 캡처를 붙이면 빨리 확인할 수 있어요. 사진 속 위치정보는 지우고 크기를 줄여서 올려요.</span>
            </div>

            {err && (
              <p role="alert" className="mt-3 text-caption text-risk">
                {err}
              </p>
            )}
            <button
              type="button"
              onClick={send}
              disabled={busy || reading || !online}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sea text-body font-semibold text-on-brand disabled:opacity-50"
            >
              {busy && <SpinRing />}
              {busy ? "보내는 중…" : "문의 보내기"}
            </button>
          </Card>

          <h2 className="mt-6 px-1 text-heading">내 문의</h2>
          {list.status === "loading" && <LoadingBlock label="내 문의 불러오는 중…" className="mt-2 h-[120px] rounded-r20" />}
          {list.status === "error" && (
            <Card className="mt-2">
              <ErrorState title="내 문의를 불러오지 못했어요" body={list.error} onRetry={load} />
            </Card>
          )}
          {list.status === "ok" && list.items.length === 0 && (
            <Card className="mt-2">
              <EmptyState title="보낸 문의가 없어요" body="궁금한 점이나 고칠 점을 위에서 보내 주세요." />
            </Card>
          )}
          {list.status === "ok" && list.items.length > 0 && (
            <ul className="mt-2 flex flex-col gap-3">
              {list.items.map((q) => (
                <li key={q.id}>
                  <InquiryItem q={q} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}

function InquiryItem({ q }: { q: Inquiry }) {
  const urls = usePhotoUrls(q.photos, INQUIRY_BUCKET);
  const when = (s: string) => new Date(s).toLocaleDateString("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" });
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-caption text-ink-secondary">
          {categoryLabel(q.category)} · {when(q.created_at)}
        </p>
        {q.status === "answered" ? <Chip tone="ok">답변 완료</Chip> : <Chip tone="neutral">접수됨</Chip>}
      </div>
      <p className="mt-2 text-body break-words whitespace-pre-line">{q.body}</p>
      {urls.length > 0 && (
        <ul className="mt-2 flex gap-2">
          {urls.map((u, i) => (
            <li key={q.photos[i]}>
              {u ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={u} alt={`첨부 사진 ${i + 1}`} className="h-16 w-16 rounded-r12 object-cover" />
              ) : (
                <span className="block h-16 w-16 rounded-r12 bg-bg-sunken" aria-hidden />
              )}
            </li>
          ))}
        </ul>
      )}
      {q.answer && (
        <div className="mt-3 rounded-r12 bg-sea-soft px-3 py-2">
          <p className="text-caption font-semibold text-sea">답변{q.answered_at ? ` · ${when(q.answered_at)}` : ""}</p>
          <p className="mt-1 text-body break-words whitespace-pre-line">{q.answer}</p>
        </div>
      )}
    </Card>
  );
}
