import type { WritingCall } from "./writing";

/** Only the owning renderer sees the current ticket. Each wait consumes one user message. */
export type ChatState =
  | { status: "idle" | "expired" | "cancelled" | "answered" }
  | { status: "waiting"; ticket: string; agent: string }
  | { status: "replying"; ticket: string; agent: string; lastTool?: WritingCall["name"]; streaming?: boolean };

export type ChatEvent = {
  state: ChatState;
  message?: { role: "you" | "agent"; text: string; agent: string; append: boolean };
};

export interface WritingChatAPI {
  chatState(session: string): Promise<ChatState>;
  sendChat(session: string, ticket: string, text: string): Promise<boolean>;
  cancelChat(session: string, ticket: string): Promise<boolean>;
  onChat(callback: (session: string, event: ChatEvent) => void): () => void;
}
