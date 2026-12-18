import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_PLACE_ID, placeById } from "@/lib/locations";
import { runDemo } from "@/lib/agent/demo";
import { runLive } from "@/lib/agent/live";
import { GeminiError, geminiKey, runGemini } from "@/lib/agent/gemini";
import { LIMITS, type AgentEvent } from "@/lib/agent/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  placeId: z.string().max(30).optional(),
  messages: z
    .array(
      z.discriminatedUnion("role", [
        z.object({ role: z.literal("user"), content: z.string().trim().min(1).max(LIMITS.userChars) }),
        z.object({ role: z.literal("assistant"), content: z.string().max(LIMITS.assistantChars) }),
      ]),
    )
    .min(1)
    .max(LIMITS.turns)
    .refine((m) => m[0].role === "user" && m[m.length - 1].role === "user", "첫 메시지와 마지막 메시지는 사용자여야 해요"),
});

// IP당 분당 요청 수 제한(서버 인스턴스 메모리 기준, 대화 내용은 저장하지 않음)
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > LIMITS.perMinute;
}

/** AI 공급자: 비워 두면 gemini. 키(AI_API_KEY)만 넣으면 Gemini 실제 모드가 된다. */
const provider = () => ((process.env.AI_PROVIDER || "gemini").trim().toLowerCase() === "anthropic" ? "anthropic" : "gemini");
const isLive = () => (provider() === "anthropic" ? !!process.env.AI_API_KEY : !!geminiKey());

/** 화면이 처음부터 "데모" 표시를 할 수 있도록 모드만 알려 준다(키 값은 보내지 않음). */
export function GET() {
  const live = isLive();
  return Response.json({ mode: live ? "live" : "demo", provider: live ? provider() : null }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return Response.json({ error: "질문이 너무 잦아요. 1분 뒤에 다시 물어봐 주세요." }, { status: 429 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    // 어떤 이유로 막혔는지 나눠 알려 준다: 한 질문이 너무 김 / 대화가 너무 길어짐 / 그 밖의 잘못된 요청
    const issues = parsed.error.issues;
    const tooLongQuestion = issues.some((i) => i.code === "too_big" && i.path.includes("content"));
    const tooLongChat = issues.some((i) => i.code === "too_big" && i.path.length === 1 && i.path[0] === "messages");
    if (tooLongChat) return Response.json({ code: "CHAT_TOO_LONG", error: "대화가 너무 길어졌어요. '새 대화 시작'을 눌러 새로 물어봐 주세요." }, { status: 400 });
    if (tooLongQuestion) return Response.json({ code: "QUESTION_TOO_LONG", error: `한 번에 ${LIMITS.userChars}자까지 물어볼 수 있어요. 질문을 줄여 주세요.` }, { status: 400 });
    return Response.json({ code: "BAD_REQUEST", error: "질문을 보내지 못했어요. 새로고침한 뒤 다시 시도해 주세요." }, { status: 400 });
  }

  const live = isLive();
  const ctx = { now: new Date(), defaultPlace: placeById(parsed.data.placeId) ?? placeById(DEFAULT_PLACE_ID)! };
  const enc = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: AgentEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      emit({ type: "meta", mode: live ? "live" : "demo" });
      try {
        if (live && provider() === "gemini") await runGemini(parsed.data.messages, ctx, emit, req.signal);
        else if (live) await runLive(parsed.data.messages, ctx, emit, req.signal);
        else await runDemo(parsed.data.messages, ctx, emit);
      } catch (err) {
        // 키·내용은 로그에 남기지 않고 종류만 남긴다.
        const kind = err instanceof Anthropic.APIError || err instanceof GeminiError ? `API ${err.status}${err instanceof GeminiError && err.reason ? ` ${err.reason}` : ""}` : err instanceof Error ? err.name : "unknown";
        console.error("[agent] 실패:", kind);
        const gem = err instanceof GeminiError ? err : null;
        const msg =
          (gem && (gem.status === 401 || gem.status === 403 || /API_KEY/.test(gem.reason))) || err instanceof Anthropic.AuthenticationError
            ? "AI 키가 올바르지 않아요. .env의 AI_API_KEY를 확인해 주세요."
            : gem?.status === 404
              ? "AI 모델 이름을 찾지 못했어요. .env의 AI_MODEL을 비우거나 확인해 주세요."
              : gem?.status === 429 || err instanceof Anthropic.RateLimitError
              ? "AI 사용량이 잠시 많아요. 조금 뒤 다시 물어봐 주세요."
              : gem?.status === 503 || gem?.status === 504
              ? "AI 서버가 지금 붐벼 답이 늦어요(구글 쪽 일시 문제). 조금 뒤 다시 물어봐 주세요."
              : "답을 만드는 중에 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.";
        emit({ type: "error", message: msg });
      }
      emit({ type: "done" });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
