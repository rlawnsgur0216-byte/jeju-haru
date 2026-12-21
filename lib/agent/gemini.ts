// 실제 모드(Gemini): Google Gemini API generateContent(REST) + 도구 호출 루프. 서버에서만 부르고 대화는 저장하지 않는다.
// 새 패키지 없이 fetch로 부른다. 필드 이름·모델 이름은 2026-12-17 Google AI 공식 문서(aistudio.google.com/docs)로 확인.
import { readFileSync } from "node:fs";
import path from "node:path";
import { formatClock, formatLong, kst } from "../date";
import { runTool, TOOL_DEFS, type ToolContext } from "./tools";
import { LIMITS, type AgentEvent, type ChatTurn } from "./types";
import { checkGrounding } from "./grounding";
import { sayPlastic } from "./wording";
import { needsLiveData } from "./intent";

/** 모델이 도구를 부르지 않고 "show_nearby_places(...)"처럼 도구 이름을 답 글자로 써 버렸는지 */
export function leaksToolCall(text: string): boolean {
  return TOOL_DEFS.some((t) => text.includes(t.name));
}

/** 기본 모델(사용자 결정 2026-12-17): 가벼운 Flash-Lite. 3.8 Flash가 붐벼 자주 503·무응답이었다. AI_MODEL로 바꿀 수 있다. */
export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
/** 기본 모델이 붐비거나(503) 느릴 때 쓰는 다른 가벼운 모델. 2026-12-17 이 키의 모델 목록(models.list)에서 확인, 작은 질문 2초대 응답. AI_FALLBACK_MODEL로 바꿀 수 있다. */
export const GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";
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

/** forceTool: 실시간 자료 질문이면 첫 차례에 도구를 꼭 부르게 한다(기억으로 날씨·요일을 지어내는 환각 방지). */
async function call(model: string, contents: Content[], signal?: AbortSignal, forceTool = false, retried = false): Promise<GeminiResponse> {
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
      toolConfig: { functionCallingConfig: { mode: forceTool ? "ANY" : "AUTO" } },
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
    return call(model, contents, signal, forceTool, true);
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
  // 환각 검사 근거: 상황 문장, 사용자·앞선 답, 이번에 받은 도구 결과
  const baseEvidence = [situation, ctx.defaultPlace.name, ...turns.map((t) => t.content)];
  let toolEvidence: string[] = [];
  let usedTool = false;
  let reviewed = false;
  let leaked = false; // 도구 이름을 글자로 쓴 답은 버리고 한 번 다시 시킨다
  // 마지막 사용자 질문이 날씨·배출·장터·행사 같은 실시간 자료 질문이면 도구를 꼭 먼저 부르게 한다. 일반 질문은 바로 답해도 된다.
  const live = needsLiveData(turns.at(-1)?.content ?? "");

  for (let round = 0; round < LIMITS.maxToolRounds; round++) {
    let data: GeminiResponse;
    try {
      data = await call(model, contents, signal, (live && !usedTool) || (leaked && !usedTool));
    } catch (err) {
      const busy = err instanceof GeminiError && (err.status === 503 || err.status === 504 || err.status === 500);
      if (!busy || model === fallback) throw err;
      // 기본 모델이 붐빔 → 가벼운 모델로 이 질문을 처음부터 다시(모델마다 생각 서명이 달라 중간부터 이어 가지 않음)
      primaryDownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      console.warn("[agent] " + model + " " + err.status + " → " + fallback + "로 바꿈");
      model = fallback;
      contents = [...initial];
      toolEvidence = [];
      usedTool = false;
      reviewed = false;
      round = -1;
      continue;
    }
    if (data.promptFeedback?.blockReason) {
      emit({ type: "error", message: "이 질문에는 답할 수 없어요. 다른 말로 물어봐 주세요." });
      return;
    }
    const cand = data.candidates?.[0];
    const parts = cand?.content?.parts ?? [];
    const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("");
    const calls = parts.filter((p) => p.functionCall);

    if (calls.length === 0 && text && cand?.finishReason !== "MAX_TOKENS") {
      if (leaksToolCall(text)) {
        if (leaked) {
          emit({ type: "error", message: "답을 만들지 못했어요. 다시 물어봐 주세요." });
          return;
        }
        leaked = true;
        console.warn("[agent] 답에 도구 이름이 섞임 → 다시 시킴");
        if (usedTool) {
          contents.push({ role: "model", parts });
          contents.push({ role: "user", parts: [{ text: "[검토] 방금 답에 도구 이름이 글자로 섞여 있어요. 도구 이름과 괄호 없이, 받은 자료만으로 답 전체를 다시 쓰세요. 이 검토 문장은 언급하지 마세요." }] });
        }
        continue;
      }
      // 도구 자료로 답했으면: 근거(도구 결과·사용자 말)에 없는 숫자·장소가 있는지 보고 한 번 고쳐 쓰게 하고, 그래도 남으면 경고를 붙인다.
      // 도구 없이 일반 지식으로 답한 경우는 화면이 "일반 지식" 표시를 붙인다(검사 대상 자료가 없음).
      const g = usedTool ? checkGrounding(text, [...baseEvidence, ...toolEvidence]) : { ok: true, missing: [] as string[] };
      if (!g.ok && !reviewed) {
        reviewed = true;
        console.warn("[agent] 근거 없는 값 " + g.missing.length + "개 → 다시 쓰게 함");
        contents.push({ role: "model", parts });
        contents.push({
          role: "user",
          parts: [{ text: `[검토] 방금 답에 도구 결과와 사용자 말에 없는 값이 있어요: ${g.missing.join(", ")}. 도구 결과에 있는 값만 쓰고, 자료에 없는 것은 "자료에 없어 모르겠어요"라고 말해서 답 전체를 다시 쓰세요. 이 검토 문장은 언급하지 마세요.` }],
        });
        continue;
      }
      emit({ type: "text", delta: sayPlastic(text) });
      if (!g.ok) emit({ type: "text", delta: `\n\n※ 일부 값(${g.missing.join(", ")})은 앱 자료에서 확인하지 못했어요. 공식 안내로 확인해 주세요.` });
      return;
    }

    if (calls.length === 0) {
      if (cand?.finishReason === "MAX_TOKENS") emit({ type: "error", message: "답이 너무 길어져 멈췄어요. 질문을 조금 좁혀 주세요." });
      else if (cand?.finishReason && !["STOP", "FINISH_REASON_UNSPECIFIED"].includes(cand.finishReason) && !text)
        emit({ type: "error", message: "이 질문에는 답할 수 없어요. 다른 말로 물어봐 주세요." });
      else if (!text) emit({ type: "error", message: "답을 만들지 못했어요. 다시 물어봐 주세요." });
      return;
    }

    // 모델이 보낸 부분(생각 서명 포함)을 그대로 되돌려 보내야 도구 호출이 이어진다.
    usedTool = true;
    contents.push({ role: "model", parts });
    const results = await Promise.all(
      calls.map(async ({ functionCall: fc }) => {
        const out = await runTool(fc!.name, fc!.args ?? {}, ctx);
        toolEvidence.push(out.content);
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
