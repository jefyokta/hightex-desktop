import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { WritingCall } from "../../shared/writing";
import type { ChatState, ChatEvent } from "../../shared/writing-chat";

type Delivery =
  | { status: "message"; role: "user"; text: string; messageId: string }
  | { status: "timeout" | "cancelled" };

const replySchema = z.strictObject({
  replyTo: z.string().uuid(),
  text: z.string().min(1).max(96000),
  more: z.boolean().optional(),
  part: z.number().int().nonnegative().optional(),
});
const result = (data: object) => ({
  isError: "error" in data,
  content: [{ type: "text" as const, text: JSON.stringify(data) }],
});

/** One external conversation per document grant, independent of the editor's writing queue. */
export class WritingChat {
  private current: ChatState = { status: "idle" };
  private deliver?: (message: Delivery) => void;
  private timer?: ReturnType<typeof setTimeout>;
  private replyId?: string;
  private part = 0;
  private length = 0;
  private closed = false;

  constructor(private notify: (event: ChatEvent) => void, private valid: () => boolean) {}

  get state() { return this.current; }

  private publish(state: ChatState, message?: ChatEvent["message"]) {
    this.current = state;
    if (!this.closed && this.valid()) this.notify({ state, message });
  }

  private wait(agent: string, seconds: number, signal: AbortSignal) {
    if (!this.valid() || this.closed || signal.aborted) return { status: "cancelled" };
    if ("ticket" in this.current) return { error: "A chat turn is already active. Finish it before waiting again." };
    const ticket = randomUUID();
    return new Promise<Delivery>(resolve => {
      const abort = () => this.cancel(ticket);
      this.deliver = message => {
        clearTimeout(this.timer);
        signal.removeEventListener("abort", abort);
        this.deliver = undefined;
        resolve(message);
      };
      signal.addEventListener("abort", abort, { once: true });
      this.timer = setTimeout(() => this.cancel(ticket, true), seconds * 1000);
      this.publish({ status: "waiting", ticket, agent });
    });
  }

  send(ticket: string, text: unknown) {
    const state = this.current;
    if (this.closed || !this.valid() || !this.deliver || state.status !== "waiting" ||
        state.ticket !== ticket || typeof text !== "string" || !text.trim() || text.length > 96000) return false;
    const messageId = randomUUID();
    this.deliver({ status: "message", role: "user", text, messageId });
    this.part = this.length = 0;
    this.timer = setTimeout(() => this.cancel(ticket, true), 5 * 60_000);
    this.replyId = messageId;
    this.publish({ ...state, status: "replying" }, { role: "you", agent: state.agent, text, append: false });
    return true;
  }

  // The external credential can be shared. Only disclose the last tool name, never its input.
  observeTool(lastTool: WritingCall["name"]) {
    const state = this.current;
    if (state.status === "replying" && (state.lastTool !== lastTool || state.streaming))
      this.publish({ ...state, lastTool, streaming: false });
  }

  private reply({ replyTo, text, more, part = 0 }: z.infer<typeof replySchema>) {
    const state = this.current;
    if (this.closed || !this.valid() || state.status !== "replying" || replyTo !== this.replyId)
      return { error: "No matching user message. Stop replying to this turn." };
    if (part !== this.part) return { error: "Out of order reply.", nextPart: this.part };
    // A partial reply must leave room for a non-empty final part.
    const remaining = more ? 1 : 0;
    if (this.length + text.length + remaining > 96000 || part + remaining >= 256)
      return { error: "Reply exceeds the limit of 96000 characters or 256 parts." };
    this.length += text.length;
    this.part++;
    if (!more) {
      clearTimeout(this.timer);
      this.replyId = undefined;
    }
    this.publish(more ? { ...state, streaming: true } : { status: "answered" },
      { role: "agent", text, agent: state.agent, append: part > 0 });
    return more ? { status: "partial", nextPart: this.part } : { status: "sent" };
  }

  cancel(ticket: string, expired = false) {
    if (!("ticket" in this.current) || this.current.ticket !== ticket) return false;
    clearTimeout(this.timer);
    this.deliver?.({ status: expired ? "timeout" : "cancelled" });
    this.replyId = undefined;
    this.publish({ status: expired ? "expired" : "cancelled" });
    return true;
  }

  close() {
    this.closed = true;
    if ("ticket" in this.current) this.cancel(this.current.ticket);
  }

  register(server: McpServer, request: Request, transport?: AbortSignal) {
    server.registerTool("wait_for_message", {
      description: "Only when the user asks to chat from HighTex, wait for one user message over this MCP request. Reply with send_message using messageId. On timeout or cancellation stop waiting.",
      inputSchema: z.strictObject({
        agent: z.string().trim().min(1).max(80).regex(/^[^\x00-\x1f]+$/).optional(),
        timeoutSeconds: z.number().int().min(1).max(50).optional(),
      }),
    }, async ({ agent = "MCP", timeoutSeconds = 45 }, ctx) => {
      const signal = AbortSignal.any([request.signal, ctx.mcpReq.signal, transport ?? request.signal]);
      return result(await this.wait(agent, timeoutSeconds, signal));
    });
    server.registerTool("send_message", {
      description: "Reply in HighTex to the messageId from wait_for_message. Set replyTo to that exact ID. Send text once, or stream ordered parts starting at part 0 with more=true until the last part.",
      inputSchema: replySchema,
    }, args => result(this.reply(args)));
  }
}
