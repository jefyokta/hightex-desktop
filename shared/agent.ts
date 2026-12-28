import { z } from "zod";

export const agentConfig = z.strictObject({
  name: z.string().trim().min(1).max(100),
  executable: z.string().min(1).max(4096).regex(/^[^\x00-\x1f]+$/),
  args: z.array(z.string().max(4096).regex(/^[^\x00-\x1f]*$/)).max(64),
  language: z.enum(["en", "id"]),
});
export type AgentConfig = z.infer<typeof agentConfig>;
export type AgentEvent =
  | { type: "prompt" }
  | { type: "text"; text: string }
  | { type: "tool"; id: string; title?: string; status: string }
  | { type: "closed" };
export type AgentResult = "ok" | "denied" | "unsupported" | "login" | "failed" | "busy" | "cancelled";
declare global {
  interface Window {
    agent: {
      connect(session: string, config: AgentConfig, proof: import("./mcp").Proof): Promise<AgentResult>;
      send(session: string, text: string): Promise<AgentResult>;
      cancel(session: string): Promise<AgentResult>;
      newSession(session: string): Promise<AgentResult>;
      disconnect(session: string): Promise<AgentResult>;
      onEvent(callback: (session: string, event: AgentEvent) => void): () => void;
    };
  }
}
