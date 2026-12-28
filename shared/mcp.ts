import { z } from "zod";
import { writingModes, type WritingMode, type WritingConnection } from "./writing";

export function privateIPv4(address: string) {
  if (!/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(address)) return false;
  const numbers = address.split(".").map(Number);
  const [a, b] = numbers;
  return numbers.every(n => n <= 255) &&
    (a === 10 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168);
}

export const clientChoice = z.enum(["vscode", "codex", "claude", "gemini", "copilot", "opencode", "cursor", "vscodeLocal", "other", "acp"]);
export type ClientChoice = z.infer<typeof clientChoice>;

const port = z.int().min(1024).max(65535);
export const networkAddress = z.strictObject({
  name: z.string().min(1).max(256), ip: z.string().refine(privateIPv4),
});
export const mcpSettings = z.strictObject({
  lan: networkAddress.nullable(),
  httpPort: port, httpsPort: port,
  localHttps: z.boolean(), lanHttps: z.boolean(),
  mode: z.enum(writingModes), idleMinutes: z.int().min(1).max(1440),
  maxMinutes: z.int().min(1).max(1440),
}).refine(s => s.httpPort !== s.httpsPort && s.idleMinutes <= s.maxMinutes);

export type McpSettings = z.infer<typeof mcpSettings>;
export const defaults: McpSettings = {
  lan: null, httpPort: 23121, httpsPort: 23122, localHttps: false, lanHttps: true,
  mode: "readOnly", idleMinutes: 30, maxMinutes: 480,
};
export function endpoint(s: McpSettings) {
  const secure = s.lan ? s.lanHttps : s.localHttps;
  return secure ? `https://${s.lan?.ip ?? "localhost"}:${s.httpsPort}/mcp`
    : `http://${s.lan?.ip ?? "127.0.0.1"}:${s.httpPort}/mcp`;
}

export type Peer = { name: string; os: string; ip: string; kind: "manual" | "oauth" | "acp" };
export type Approval = Peer & { request: string; redirect: string; until: number };
export type Access = Peer & {
  mode: WritingMode; at: number; url: string;
  result: "connected" | "denied" | "expired" | "revoked" | "network" | "timeout";
};
export type McpStatus = WritingConnection & {
  documentId: string; mode: WritingMode; connected?: boolean; peer?: Peer; pending?: Approval; expires?: number;
  transfer?: { target: string; request: string; mode: WritingMode };
};
export type McpState = {
  client?: ClientChoice; configuredClient?: ClientChoice;
  settings: McpSettings; interfaces: NonNullable<McpSettings["lan"]>[];
  cloud: boolean; configured: boolean; native: boolean; available: boolean;
  certificate?: { expires: string; fingerprint: string };
  history: Access[]; active?: McpStatus; networkChanged: boolean;
};

export const proofSchema = z.union([z.string().min(1).max(1024), z.literal(true)]);
export type Proof = z.infer<typeof proofSchema>;
export const settingAction = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("client"), client: clientChoice }),
  z.strictObject({ type: z.literal("configure"), settings: mcpSettings, confirmed: z.string().optional(), insecure: z.boolean() }),
  z.strictObject({ type: z.literal("password"), next: z.string().min(8).max(1024), previous: z.string().max(1024), recover: z.boolean() }),
  z.strictObject({ type: z.literal("native"), password: z.string().min(1).max(1024), enabled: z.boolean() }),
  z.strictObject({ type: z.literal("certificate"), action: z.enum(["generate", "import", "export"]) }),
  z.strictObject({ type: z.literal("clear") }),
  z.strictObject({ type: z.literal("revoke"), session: z.string() }),
]);
export const agentMemory = z.string().trim().max(4000);
export interface McpApi {
  memory(session: string, value?: string): Promise<string>;
  state(): Promise<McpState>;
  settings(guide?: boolean): Promise<void>;
  update(action: z.infer<typeof settingAction>): Promise<string | undefined>;
  manual(session: string, proof: Proof): Promise<string>;
  decide(session: string, request: string, grant?: { proof: Proof; mode: WritingMode }): Promise<void>;
  destination(session: string, request: string, target: string): Promise<void>;
  ready(session: string, request: string, parent?: string): Promise<void>;
  onStatus(callback: (state?: McpStatus, reason?: Access["result"]) => void): () => void;
}
