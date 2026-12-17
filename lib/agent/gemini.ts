// 실제 모드(Gemini): Google Gemini API generateContent(REST) + 도구 호출 루프. 서버에서만 부르고 대화는 저장하지 않는다.
// 새 패키지 없이 fetch로 부른다. 필드 이름·모델 이름은 2026-12-17 Google AI 공식 문서(aistudio.google.com/docs)로 확인.
import { readFileSync } from "node:fs";
import path from "node:path";
import { formatClock, formatLong, kst } from "../date";
import { runTool, TOOL_DEFS, type ToolContext } from "./tools";
import { LIMITS, type AgentEvent, type ChatTurn } from "./types";

/** 무료 등급에서 쓸 수 있는 안정판(Stable) Flash 모델. AI_MODEL로 바꿀 수 있다. */
export const GEMINI_DEFAULT_MODEL = "gemini-3.8-flash";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
/** 기본 모델이 붐비거나(503) 느릴 때 쓰는 가벼운 모델. 2026-12-17 이 키의 모델 목록(models.list)에서 확인, 작은 질문 2초대 응답. AI_FALLBACK_MODEL로 바꿀 수 있다. */
export const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
/** 한 번 부를 때 기다리는 최대 시간. 넘으면 가벼운 모델로 바꾼다. */
const CALL_TIMEOUT_MS = 20_000;
/** 기본 모델이 실패하면 이 시간 동안은 바로 가벼운 모델을 쓴다(다음 질문이 또 20초 기다리지 않게). */
const PRIMARY_COOLDOWN_MS = 5 * 60_000;
let primaryDownUntil = 0;

export class GeminiError extends Error {
  status: number;
  reason: string;
  constructor(status: number, reason: string) {
    super(`Gemini ${status} ${reason}`);
    this.name = "GeminiError";
    this.status = status;
    this.reason = reason;
  }
}

interface Part {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string };
  functionResponse?: { name: string; id?: string; response: Record<string, unknown> };
}
interface Content {
  role: "user" | "model";
  parts: Part[];
}

let systemPrompt: string | null = null;
function loadSystemPrompt() {
  systemPrompt ??= readFileSync(path.join(process.cwd(), "agent", "system-prompt.md"), "utf8");
  return systemPrompt;
}

/** Gemini 함수 선언의 parameters는 OpenAPI 스키마 일부만 받으므로 additionalProperties를 뺀다. */
function toSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(toSchema);
  if (s && typeof s === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(s)) if (k !== "additionalProperties") out[k] = toSchema(v);
    return out;
  }
  return s;
}

export const GEMINI_TOOLS = [{ functionDeclarations: TOOL_DEFS.map((t) => ({ name: t.name, description: t.description, parameters: toSchema(t.input_schema) })) }];

export function geminiKey() {
  return process.env.AI_API_KEY || process.env.GEMINI_API_KEY || "";
}

async function call(model: string, contents: Content[], signal?: AbortSignal, retried = false): Promise<GeminiResponse> {
  const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey() },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: loadSystemPrompt() }] },
      contents,
      tools: GEMINI_TOOLS,
      toolConfig: { functionCallingConfig: { mode: "AUTO" } },
      generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "LOW" } },
    }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  } catch (err) {
    // 사용자가 멈춘 게 아니라 시간이 넘은 것이면 504로 알린다
    if (timeout.aborted && !signal?.aborted) throw new GeminiError(504, "TIMEOUT");
    throw err;
  }
  const body = await res.json().catch(() => null);
  // 503(모델이 잠시 붐빔)은 1.5초 뒤 한 번만 다시 시도한다.
  if (res.status === 503 && !retried && !signal?.aborted) {
    await new Promise((r) => setTimeout(r, 1500));
    return call(model, contents, signal, true);
  }
  if (!res.ok) {
    // 키나 응답 내용은 남기지 않고 상태·이유 코드만 쓴다.
    const reason = body?.error?.details?.find((d: { reason?: string }) => d.reason)?.reason ?? body?.error?.status ?? "";
    throw new GeminiError(res.status, String(reason));
  }
  return body as GeminiResponse;
}

type GeminiResponse = {
  candidates?: { content?: Content; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

export async function runGemini(turns: ChatTurn[], ctx: ToolContext, emit: (e: AgentEvent) => void, signal?: AbortSignal) {
  const primary = process.env.AI_MODEL || GEMINI_DEFAULT_MODEL;
  const fallback = process.env.AI_FALLBACK_MODEL || GEMINI_FALLBACK_MODEL;
  let model = Date.now() < primaryDownUntil ? fallback : primary;
  const k = kst(ctx.now);
  const situation = `[상황] 지금은 ${formatLong(k.ymd)} ${formatClock(k.hour, k.minute)}(KST, 날짜 ${k.ymd})이고, 사용자가 고른 동네는 ${ctx.defaultPlace.name}(${ctx.defaultPlace.city === "jeju-si" ? "제주시" : "서귀포시"})예요.`;

  const initial: Content[] = turns.map((t, i) =>
    i === turns.length - 1 && t.role === "user"
      ? { role: "user", parts: [{ text: situation }, { text: t.content }] }
      : { role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] },
  );

  let contents: Content[] = [...initial];
  const shown = new Set<string>(); // 처음부터 다시 할 때 같은 "확인한 정보" 칩이 두 번 나오지 않게

  for (let round = 0; round < LIMITS.maxToolRounds; round++) {
    let data: GeminiResponse;
    try {
      data = await call(model, contents, signal);
    } catch (err) {
      const busy = err instanceof GeminiError && (err.status === 503 || err.status === 504 || err.status === 500);
      if (!busy || model === fallback) throw err;
      // 기본 모델이 붐빔 → 가벼운 모델로 이 질문을 처음부터 다시(모델마다 생각 서명이 달라 중간부터 이어 가지 않음)
      primaryDownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      console.warn("[agent] " + model + " " + err.status + " → " + fallback + "로 바꿈");
      model = fallback;
      contents = [...initial];
      round = -1;
      continue;
    }
    if (data.promptFeedback?.blockReason) {
      emit({ type: "error", message: "이 질문에는 답할 수 없어요. 날씨·배출·장터·클린하우스에 대해 물어봐 주세요." });
      return;
    }
    const cand = data.candidates?.[0];
    const parts = cand?.content?.parts ?? [];
    const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("");
    if (text) emit({ type: "text", delta: text });

    const calls = parts.filter((p) => p.functionCall);
    if (calls.length === 0) {
      if (cand?.finishReason === "MAX_TOKENS") emit({ type: "error", message: "답이 너무 길어져 멈췄어요. 질문을 조금 좁혀 주세요." });
      else if (cand?.finishReason && !["STOP", "FINISH_REASON_UNSPECIFIED"].includes(cand.finishReason) && !text)
        emit({ type: "error", message: "이 질문에는 답할 수 없어요. 날씨·배출·장터·클린하우스에 대해 물어봐 주세요." });
      else if (!text) emit({ type: "error", message: "답을 만들지 못했어요. 다시 물어봐 주세요." });
      return;
    }

    // 모델이 보낸 부분(생각 서명 포함)을 그대로 되돌려 보내야 도구 호출이 이어진다.
    contents.push({ role: "model", parts });
    const results = await Promise.all(
      calls.map(async ({ functionCall: fc }) => {
        const out = await runTool(fc!.name, fc!.args ?? {}, ctx);
        const seen = fc!.name + "|" + out.summary;
        if (!shown.has(seen)) {
          shown.add(seen);
          emit({ type: "tool", name: fc!.name, summary: out.summary, source: out.source, ok: out.ok });
          if (out.ui) emit(out.ui);
        }
        let response: Record<string, unknown>;
        try {
          response = { result: JSON.parse(out.content) };
        } catch {
          response = { result: out.content };
        }
        return { functionResponse: { name: fc!.name, ...(fc!.id ? { id: fc!.id } : {}), response } };
      }),
    );
    contents.push({ role: "user", parts: results });
  }
  emit({ type: "error", message: "확인할 것이 너무 많아 멈췄어요. 한 가지씩 물어봐 주세요." });
}
