"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Sparkles } from "lucide-react";

export const PENDING_QUESTION_KEY = "jh.pendingQuestion";
export const MAX_QUESTION = 300;

/** 질문창. onSubmit이 없으면 물어보기 화면으로 질문을 넘긴다(주소창에 질문을 싣지 않음). */
export function AskBar({ placeholder = "오늘 페트병 버려도 돼?", onSubmit, disabled }: { placeholder?: string; onSubmit?: (q: string) => void; disabled?: boolean }) {
  const [q, setQ] = useState("");
  const router = useRouter();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = q.trim();
    if (!text || disabled) return;
    if (onSubmit) {
      onSubmit(text);
      setQ("");
      return;
    }
    sessionStorage.setItem(PENDING_QUESTION_KEY, text);
    router.push("/ask");
  };

  const near = q.length >= MAX_QUESTION - 50;
  return (
    <div>
    <form onSubmit={submit} className="flex h-14 items-center gap-2 rounded-full border border-line bg-bg-raised pr-2 pl-4 focus-within:border-sea focus-within:ring-2 focus-within:ring-sea" role="search">
      <Sparkles size={20} strokeWidth={1.75} className="shrink-0 text-sea" aria-hidden />
      <label htmlFor="ask-input" className="sr-only">
        제주 ᄒᆞ루 Agent에게 물어보기
      </label>
      <input
        id="ask-input"
        value={q}
        onChange={(e) => setQ(e.target.value.slice(0, MAX_QUESTION))}
        maxLength={MAX_QUESTION}
        aria-describedby="ask-count"
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="send"
        className="min-w-0 flex-1 self-stretch bg-transparent text-body text-ink-primary placeholder:text-ink-secondary focus:outline-none"
      />
      <button type="submit" aria-label="보내기" disabled={!q.trim() || disabled} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sea text-on-brand disabled:opacity-40">
        <ArrowUp size={20} strokeWidth={1.75} aria-hidden />
      </button>
    </form>
    <p id="ask-count" className={`mt-1 pr-4 text-right text-caption ${near ? "font-medium text-warn" : "text-ink-tertiary"}`} aria-live={near ? "polite" : "off"}>
      <span className="sr-only">질문 글자 수 </span>
      {q.length}/{MAX_QUESTION}
    </p>
    </div>
  );
}
