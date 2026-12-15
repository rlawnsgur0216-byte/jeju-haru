export type AgentMode = "live" | "demo";

export type AgentEvent =
  | { type: "meta"; mode: AgentMode }
  | { type: "tool"; name: string; summary: string; source: string; ok: boolean }
  | { type: "text"; delta: string }
  | { type: "done" }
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
