export type AgentMode = "live" | "demo";

export type AgentEvent =
  | { type: "meta"; mode: AgentMode }
  | { type: "tool"; name: string; summary: string; source: string; ok: boolean }
  | { type: "text"; delta: string }
  | { type: "done" }
  /** 답 아래에 근처 실제 장소(카카오, 브라우저에서 실시간 검색·저장 안 함)를 보여 달라는 신호 */
  | { type: "spots"; placeId: string; mode: "indoor" | "outdoor" }
  | { type: "error"; message: string };

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export const LIMITS = {
  userChars: 300,
  assistantChars: 3000,
  turns: 12,
  perMinute: 10,
  maxToolRounds: 6,
} as const;
