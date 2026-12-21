"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { NearbySpots } from "@/components/OutingToday";
import { placeById } from "@/lib/locations";
import { AlertCircle, Check, History, RotateCw, Sparkles, WifiOff, X } from "lucide-react";
import { AskBar, PENDING_QUESTION_KEY } from "@/components/AskBar";
import { usePlace } from "@/components/PlaceProvider";
import { useOnline } from "@/components/hooks";
import { CircleButton, DemoChip, PageHeader, SpinRing } from "@/components/ui";
import { BackLink } from "@/components/BackLink";
import { formatClock, kst } from "@/lib/date";
import type { AgentEvent, AgentMode, ChatTurn } from "@/lib/agent/types";
import { LIMITS } from "@/lib/agent/types";

interface ToolLine {
  name: string;
  summary: string;
  source: string;
  ok: boolean;
}
type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; text: string; tools: ToolLine[]; status: "streaming" | "done" | "error"; error?: string; errorCode?: string; at: string; retryOf?: number; spots?: { placeId: string; mode: "indoor" | "outdoor" } };

const SUGGESTIONS = ["내일 아침 바람 괜찮아?", "이번 주 제주 행사 알려줘", "오늘 플라스틱 버려도 돼?", "고기국수 맛있게 먹는 법"];

// 대화는 이 화면의 메모리에만 있다. 서버·브라우저 저장소에 남기지 않는다.
export function AskScreen() {
  const { place, ready } = usePlace();
  const online = useOnline();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [mode, setMode] = useState<AgentMode | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const idRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pendingDone = useRef(false);

  useEffect(() => {
    fetch("/api/agent")
      .then((r) => r.json())
      .then((d: { mode: AgentMode; provider?: string | null }) => {
        setMode(d.mode);
        setProvider(d.provider ?? null);
      })
      .catch(() => {});
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (msgs.length) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  const patch = useCallback((id: number, f: (m: Extract<Msg, { role: "assistant" }>) => Partial<Extract<Msg, { role: "assistant" }>>) => {
    setMsgs((all) => all.map((m) => (m.id === id && m.role === "assistant" ? { ...m, ...f(m) } : m)));
  }, []);

  const send = useCallback(
    async (question: string, base?: Msg[]) => {
      if (busy) return;
      const history = base ?? msgs;
      const userMsg: Msg = { id: ++idRef.current, role: "user", text: question };
      const n = new Date();
      const k = kst(n);
      const reply: Msg = { id: ++idRef.current, role: "assistant", text: "", tools: [], status: "streaming", at: formatClock(k.hour, k.minute) };
      const next = [...history, userMsg, reply];
      setMsgs(next);
      setBusy(true);

      // 보낼 대화: 실패한 답은 빼고, 최근 것만(첫 메시지는 사용자)
      let turns: ChatTurn[] = [...history, userMsg]
        .filter((m) => m.role === "user" || (m.status === "done" && m.text))
        .map((m) => ({ role: m.role, content: m.text.slice(0, m.role === "user" ? LIMITS.userChars : LIMITS.assistantChars) }));
      turns = turns.slice(-LIMITS.turns);
      while (turns.length && turns[0].role !== "user") turns.shift();

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ placeId: place.id, messages: turns }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const body = await res.json().catch(() => ({}));
          throw Object.assign(new Error(body.error ?? "답을 받지 못했어요. 잠시 뒤 다시 시도해 주세요."), { code: body.code as string | undefined });
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            const e = JSON.parse(line) as AgentEvent;
            if (e.type === "meta") setMode(e.mode);
            else if (e.type === "tool") patch(reply.id, (m) => ({ tools: [...m.tools, { name: e.name, summary: e.summary, source: e.source, ok: e.ok }] }));
            else if (e.type === "text") patch(reply.id, (m) => ({ text: m.text + e.delta }));
            else if (e.type === "spots") patch(reply.id, () => ({ spots: { placeId: e.placeId, mode: e.mode } }));
            else if (e.type === "error") patch(reply.id, () => ({ status: "error", error: e.message }));
            else if (e.type === "done") patch(reply.id, (m) => ({ status: m.status === "error" ? "error" : "done" }));
          }
        }
        patch(reply.id, (m) => (m.status === "streaming" ? { status: "done" } : {}));
      } catch (err) {
        if (ctrl.signal.aborted) {
          patch(reply.id, () => ({ status: "error", error: "질문이 중간에 멈췄어요." }));
          return;
        }
        const offline = typeof navigator !== "undefined" && !navigator.onLine;
        patch(reply.id, () => ({
          status: "error",
          error: offline ? "인터넷 연결이 끊겼어요. 연결되면 다시 시도해 주세요." : err instanceof Error ? err.message : "답을 받지 못했어요.",
          errorCode: (err as { code?: string } | null)?.code,
        }));
      } finally {
        setBusy(false);
      }
    },
    [busy, msgs, patch, place.id],
  );

  // 오늘 화면의 질문창에서 넘어온 질문은 한 번만 보낸다.
  useEffect(() => {
    if (!ready || pendingDone.current) return;
    // 개발 모드에서 효과가 두 번 실행돼도(마운트→정리→마운트) 질문이 취소되지 않도록 한 틱 미룬다.
    const t = setTimeout(() => {
      pendingDone.current = true;
      const q = sessionStorage.getItem(PENDING_QUESTION_KEY);
      if (q) {
        sessionStorage.removeItem(PENDING_QUESTION_KEY);
        void send(q);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [ready, send]);

  const retry = (assistantId: number) => {
    const i = msgs.findIndex((m) => m.id === assistantId);
    const q = msgs[i - 1];
    if (!q || q.role !== "user") return;
    void send(q.text, msgs.slice(0, i - 1));
  };

  const reset = () => {
    abortRef.current?.abort();
    setBusy(false);
    setMsgs([]);
    setHistoryOpen(false);
  };

  const questions = msgs.filter((m): m is Extract<Msg, { role: "user" }> => m.role === "user");

  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(68px+max(env(safe-area-inset-bottom),16px)+176px)]">
      <div className="pt-2">
        <BackLink fallback="/search" />
      </div>
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            제주하루 Agent {mode === "demo" && <DemoChip />}
          </span>
        }
        title="AI에게 물어보기"
        right={
          <CircleButton label="이번 대화의 질문 목록" onClick={() => setHistoryOpen((v) => !v)}>
            <History size={20} strokeWidth={1.75} aria-hidden />
          </CircleButton>
        }
      />

      {historyOpen && (
        <section aria-label="이번 대화의 질문" className="mb-4 rounded-r16 border border-line bg-bg-raised p-3 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="text-label font-semibold text-ink-secondary">이번 대화의 질문</h2>
            <button type="button" onClick={() => setHistoryOpen(false)} aria-label="질문 목록 닫기" className="flex h-11 w-11 items-center justify-center rounded-full text-ink-tertiary hover:bg-bg-sunken">
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          {questions.length ? (
            <ul className="flex flex-col">
              {questions.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center rounded-r8 px-2 text-left text-body text-ink-primary hover:bg-bg-base"
                    onClick={() => {
                      document.getElementById(`m-${m.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                      setHistoryOpen(false);
                    }}
                  >
                    <span className="line-clamp-1">{m.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 py-2 text-caption text-ink-secondary">아직 질문이 없어요.</p>
          )}
          <p className="mt-2 px-2 text-caption text-ink-secondary">대화는 저장하지 않아요. 화면을 닫으면 사라져요.</p>
          {questions.length > 0 && (
            <button type="button" onClick={reset} className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-4 text-body font-medium text-sea">
              <RotateCw size={16} strokeWidth={1.75} aria-hidden /> 새 대화 시작
            </button>
          )}
        </section>
      )}

      <div role="log" aria-live="polite" aria-busy={busy} className="flex flex-col gap-5">
        {msgs.length === 0 && <Intro placeName={place.name} demo={mode === "demo"} />}
        {msgs.map((m) =>
          m.role === "user" ? (
            <p id={`m-${m.id}`} key={m.id} className="ml-auto max-w-[82%] rounded-r20 rounded-br-r6 bg-deep px-4 py-3 text-body whitespace-pre-wrap text-on-deep">
              {m.text}
            </p>
          ) : (
            <AgentMessage key={m.id} m={m} onRetry={() => retry(m.id)} onReset={reset} />
          ),
        )}
        <div ref={endRef} />
      </div>

      <div className="fixed left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 bg-bg-base/95 px-5 pt-2 pb-2 backdrop-blur" style={{ bottom: "calc(68px + max(env(safe-area-inset-bottom), 16px))" }}>
        {!online && (
          <p role="status" className="mb-2 flex items-center gap-1.5 rounded-r12 bg-warn-soft px-3 py-2 text-caption text-warn">
            <WifiOff size={16} strokeWidth={1.75} aria-hidden /> 오프라인이에요. 연결되면 물어볼 수 있어요.
          </p>
        )}
        <div className="no-scrollbar -mx-5 mb-2 flex gap-2 overflow-x-auto px-5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy || !online}
              onClick={() => void send(s)}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line bg-bg-raised px-4 text-body font-medium whitespace-nowrap text-sea disabled:opacity-40"
            >
              {s}
            </button>
          ))}
        </div>
        <AskBar placeholder="무엇이든 물어보세요" onSubmit={(q) => void send(q)} disabled={busy || !online} />
        <p className="mt-1.5 text-center text-label text-ink-secondary">
          AI 답변은 참고용이에요. 중요한 일은 공식 안내를 확인하세요.
          {mode === "live" && provider === "gemini" && " Gemini 무료 버전이라 입력한 글이 Google 서비스 개선에 쓰일 수 있으니 개인정보는 넣지 마세요."}
        </p>
      </div>
    </main>
  );
}

function Intro({ placeName, demo }: { placeName: string; demo: boolean }) {
  return (
    <section className="rounded-r20 border border-line bg-bg-raised p-5">
      <p className="flex items-center gap-2 text-heading text-ink-primary">
        <Sparkles size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 무엇이든 물어보세요
      </p>
      <p className="mt-2 text-body text-ink-secondary">
        날씨·바람, 배출 요일, 오일장, 제주 행사, 근처 클린하우스는 실제 자료를 확인하고 답해요(지금은 <strong className="font-semibold text-ink-primary">{placeName}</strong> 기준). 여행 팁·음식·상식 같은 다른 질문도 편하게 물어보세요.
      </p>
      {demo && <p className="mt-3 rounded-r12 bg-citrus-soft px-3 py-2 text-caption text-citrus-ink">AI 키가 연결되지 않아 데모 모드예요. 문장은 정해진 규칙으로 만들지만, 날씨·배출·장터·바다 자료는 아래 출처의 실제 자료로 답해요.</p>}
    </section>
  );
}

function AgentMessage({ m, onRetry, onReset }: { m: Extract<Msg, { role: "assistant" }>; onRetry: () => void; onReset: () => void }) {
  const sources = [...new Set(m.tools.map((t) => t.source).filter(Boolean))];
  const thinking = m.status === "streaming" && !m.text;
  return (
    <article id={`m-${m.id}`} className="flex max-w-[92%] flex-col gap-2" aria-label="Agent 답변">
      <p className="flex items-center gap-1.5 text-label font-semibold text-ink-secondary">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sea-soft text-sea" aria-hidden>
          <Sparkles size={14} strokeWidth={1.75} />
        </span>
        Agent
      </p>

      {m.tools.length > 0 && (
        <div className="rounded-r12 bg-bg-sunken px-3 py-2.5">
          <p className="text-label font-semibold text-ink-secondary">확인한 정보</p>
          <ul className="mt-1 flex flex-col gap-1">
            {m.tools.map((t, i) => (
              <li key={i} className="flex items-start gap-1.5 text-caption text-ink-primary">
                {t.ok ? <Check size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-ok" aria-label="확인함" /> : <AlertCircle size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warn" aria-label="자료 없음" />}
                <span>{t.summary}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {thinking && (
        <p className="flex items-center gap-2 rounded-r20 rounded-tl-r6 border border-line bg-bg-raised px-4 py-3 text-body text-ink-secondary">
          <SpinRing size={16} />
          확인하는 중…
        </p>
      )}

      {m.text && (
        <div className="rounded-r20 rounded-tl-r6 border border-line bg-bg-raised px-4 py-3">
          <p className="text-body whitespace-pre-wrap text-ink-primary">{m.text}</p>
          {m.status === "done" && m.tools.length === 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
              <span className="inline-flex items-center rounded-full bg-bg-sunken px-2.5 py-1 text-label text-ink-secondary">AI 일반 지식 · 최신 정보는 공식 안내로 확인</span>
            </div>
          )}
          {m.status !== "streaming" && sources.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
              {sources.map((s) => (
                <span key={s} className="inline-flex items-center rounded-full bg-bg-sunken px-2.5 py-1 text-label text-ink-secondary">
                  {s}
                </span>
              ))}
              <span className="inline-flex items-center rounded-full bg-bg-sunken px-2.5 py-1 text-label text-ink-secondary">오늘 {m.at} 확인</span>
            </div>
          )}
        </div>
      )}

      {m.status !== "streaming" && m.spots && placeById(m.spots.placeId) && (
        <div className="rounded-r20 border border-line bg-bg-raised px-4 py-3">
          <p className="text-caption font-medium text-ink-secondary">{placeById(m.spots.placeId)!.name} 근처 {m.spots.mode === "indoor" ? "실내" : "야외"} 장소</p>
          <NearbySpots place={placeById(m.spots.placeId)!} mode={m.spots.mode} note="장소를 고른 건 AI가 아니라 카카오 거리순 검색이에요." />
        </div>
      )}

      {m.status === "error" && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-r12 bg-risk-soft px-3 py-2 text-caption text-risk">
          <AlertCircle size={16} strokeWidth={1.75} aria-hidden />
          <span className="flex-1">{m.error}</span>
          {m.errorCode === "CHAT_TOO_LONG" ? (
            <button type="button" onClick={onReset} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-bg-raised px-3 font-medium text-risk">
              <RotateCw size={14} strokeWidth={1.75} aria-hidden /> 새 대화 시작
            </button>
          ) : m.errorCode === "QUESTION_TOO_LONG" ? null : (
            <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-bg-raised px-3 font-medium text-risk">
              <RotateCw size={14} strokeWidth={1.75} aria-hidden /> 다시 묻기
            </button>
          )}
        </div>
      )}
    </article>
  );
}
