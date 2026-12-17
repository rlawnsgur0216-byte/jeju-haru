// 실제 모드: Anthropic Messages API + 도구 호출 루프(서버에서만). 대화는 저장하지 않는다.
import { readFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { formatClock, formatLong, kst } from "../date";
import { runTool, TOOL_DEFS, type ToolContext } from "./tools";
import { LIMITS, type AgentEvent, type ChatTurn } from "./types";

let systemPrompt: string | null = null;
function loadSystemPrompt() {
  systemPrompt ??= readFileSync(path.join(process.cwd(), "agent", "system-prompt.md"), "utf8");
  return systemPrompt;
}

export const DEFAULT_MODEL = "claude-opus-5-5";

export async function runLive(turns: ChatTurn[], ctx: ToolContext, emit: (e: AgentEvent) => void, signal?: AbortSignal) {
  const client = new Anthropic({ apiKey: process.env.AI_API_KEY });
  const model = process.env.AI_MODEL || DEFAULT_MODEL;
  const k = kst(ctx.now);
  const situation = `[상황] 지금은 ${formatLong(k.ymd)} ${formatClock(k.hour, k.minute)}(KST, 날짜 ${k.ymd})이고, 사용자가 고른 동네는 ${ctx.defaultPlace.name}(${ctx.defaultPlace.city === "jeju-si" ? "제주시" : "서귀포시"})예요.`;

  // 마지막 사용자 메시지 앞에 현재 시각·동네를 붙인다(시스템 프롬프트는 고정해 캐시를 살린다).
  const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((t, i) =>
    i === turns.length - 1 && t.role === "user"
      ? { role: "user", content: [{ type: "text", text: situation }, { type: "text", text: t.content }] }
      : { role: t.role, content: t.content },
  );

  const tools: Anthropic.Beta.BetaTool[] = TOOL_DEFS.map((t) => ({ ...t, eager_input_streaming: true }));

  for (let round = 0; round < LIMITS.maxToolRounds; round++) {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: loadSystemPrompt(), cache_control: { type: "ephemeral" } }],
        output_config: { effort: "medium" },
        tools,
        messages,
      },
      { signal },
    );
    stream.on("text", (delta) => emit({ type: "text", delta }));

    let message: Anthropic.Beta.BetaMessage;
    try {
      message = await stream.finalMessage();
    } catch (err) {
      if (err instanceof Anthropic.APIError) throw err;
      if (round < LIMITS.maxToolRounds - 1) continue; // 연결 끊김·도구 입력 파싱 실패는 한 번 더
      throw err;
    }

    if (message.stop_reason === "refusal") {
      emit({ type: "error", message: "이 질문에는 답할 수 없어요. 날씨·배출·장터·클린하우스에 대해 물어봐 주세요." });
      return;
    }
    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: message.content });
      continue;
    }
    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) return; // end_turn 등
    if (message.stop_reason === "max_tokens") {
      emit({ type: "error", message: "답이 너무 길어져 멈췄어요. 질문을 조금 좁혀 주세요." });
      return;
    }

    messages.push({ role: "assistant", content: message.content }); // 생각 블록 포함 그대로
    const results = await Promise.all(
      toolUses.map(async (tu) => {
        const out = await runTool(tu.name, tu.input, ctx);
        emit({ type: "tool", name: tu.name, summary: out.summary, source: out.source, ok: out.ok });
        if (out.ui) emit(out.ui);
        return { type: "tool_result" as const, tool_use_id: tu.id, content: out.content, is_error: !out.ok || undefined };
      }),
    );
    messages.push({ role: "user", content: results });
  }
  emit({ type: "error", message: "확인할 것이 너무 많아 멈췄어요. 한 가지씩 물어봐 주세요." });
}
