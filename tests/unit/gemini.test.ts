import { describe, it, expect } from "vitest";
import { runGemini, GEMINI_TOOLS, GeminiError } from "@/lib/agent/gemini";
import { placeById } from "@/lib/locations";
import type { AgentEvent } from "@/lib/agent/types";

// 실제 Gemini를 부르지 않고 fetch를 가짜로 바꿔 도구 호출 흐름만 확인한다.
const ctx = { now: new Date("2026-12-16T10:24:00+09:00"), defaultPlace: placeById("nohyeong")! };

async function withFakeFetch(replies: { status?: number; body: unknown }[], fn: (sent: { url: string; headers: Record<string, string>; body: any }[]) => Promise<void>) {
  const real = globalThis.fetch;
  const sent: { url: string; headers: Record<string, string>; body: any }[] = [];
  const prevKey = process.env.AI_API_KEY;
  process.env.AI_API_KEY = "test-key";
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    const r = replies.shift()!;
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  }) as typeof fetch;
  try {
    await fn(sent);
  } finally {
    globalThis.fetch = real;
    if (prevKey === undefined) delete process.env.AI_API_KEY;
    else process.env.AI_API_KEY = prevKey;
  }
}

describe("Gemini 실제 모드(가짜 응답)", () => {
  it("도구를 부르고, 서명 포함 모델 부분을 그대로 돌려보내고, 결과로 답한다", async () => {
    const callPart = { functionCall: { name: "get_waste_rules", args: {}, id: "c1" }, thoughtSignature: "sig-1" };
    await withFakeFetch(
      [
        { body: { candidates: [{ content: { role: "model", parts: [callPart] }, finishReason: "STOP" }] } },
        { body: { candidates: [{ content: { role: "model", parts: [{ text: "생각", thought: true }, { text: "오늘은 플라스틱을 낼 수 있어요." }] }, finishReason: "STOP" }] } },
      ],
      async (sent) => {
        const ev: AgentEvent[] = [];
        await runGemini([{ role: "user", content: "오늘 플라스틱 버려도 돼?" }], ctx, (e) => ev.push(e));
        expect(sent).toHaveLength(2);
        expect(sent[0].url).toContain(":generateContent");
        expect(sent[0].headers["x-goog-api-key"]).toBe("test-key");
        expect(sent[0].body.contents[0].parts[0].text).toContain("[상황]");
        const second = sent[1].body.contents;
        expect(second[1]).toEqual({ role: "model", parts: [callPart] });
        expect(second[2].role).toBe("user");
        expect(second[2].parts[0].functionResponse.id).toBe("c1");
        expect(second[2].parts[0].functionResponse.name).toBe("get_waste_rules");
        expect(ev.filter((e) => e.type === "tool").map((e) => (e as { name: string }).name)).toEqual(["get_waste_rules"]);
        const text = ev.filter((e) => e.type === "text").map((e) => (e as { delta: string }).delta).join("");
        expect(text).toBe("오늘은 플라스틱을 낼 수 있어요.");
      },
    );
  });

  it("키 오류는 GeminiError(상태·이유)로 올린다", async () => {
    await withFakeFetch([{ status: 400, body: { error: { status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } } }], async () => {
      let err: unknown = null;
      try {
        await runGemini([{ role: "user", content: "안녕" }], ctx, () => {});
      } catch (e) {
        err = e;
      }
      expect(err instanceof GeminiError).toBe(true);
      expect((err as GeminiError).reason).toBe("API_KEY_INVALID");
    });
  });

  it("함수 선언에는 Gemini가 받지 않는 additionalProperties가 없다", () => {
    expect(JSON.stringify(GEMINI_TOOLS)).not.toContain("additionalProperties");
    expect(GEMINI_TOOLS[0].functionDeclarations.map((d) => d.name)).toContain("get_sea_sky");
  });
});
