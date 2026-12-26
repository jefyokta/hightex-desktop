import { expect, test } from "bun:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { WritingServer } from "../electron/server/writing-server";
import type { ChatEvent } from "../shared/writing-chat";

async function until(ready: () => boolean) {
  for (let i = 0; i < 200; i++) {
    if (ready()) return;
    await Bun.sleep(10);
  }
  throw Error("Chat did not reach the expected state");
}

test("external MCP chat streams user input on a single wait, alongside document tools", async () => {
  const events: ChatEvent[] = [];
  const server = new WritingServer(event => events.push(event));
  const client = new Client({ name: "example", version: "1" });
  const acp = new Client({ name: "independent", version: "1" });
  try {
    const { url, token } = await server.start(async () => ({ result: { title: "Book" } }), 0);
    const transport = (key: string) => new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { Authorization: "Bearer " + key } },
    });
    await client.connect(transport(token));
    await acp.connect(transport(server.issueAgentToken()));
    expect((await acp.listTools()).tools.some(t => t.name === "wait_for_message")).toBe(false);
    const call = async (name: string, args = {}) => {
      const reply = await client.callTool({ name, arguments: args });
      const item = reply.content[0];
      if (item.type !== "text") throw Error("Expected a text result");
      return JSON.parse(item.text);
    };
    const chat = server.chat!;
    const waiting = call("wait_for_message", { agent: "Example" });
    await until(() => chat.state.status === "waiting");
    const state = chat.state;
    if (state.status !== "waiting") throw Error("Missing listener");
    expect(state.agent).toBe("Example");
    expect((await call("wait_for_message")).error).toContain("already active");
    expect((await call("get_document")).title).toBe("Book");
    expect(chat.send("wrong", "test")).toBe(false);
    expect(chat.send(state.ticket, " ")).toBe(false);
    expect(chat.send(state.ticket, "Continue")).toBe(true);
    expect(chat.send(state.ticket, "duplicate")).toBe(false);
    const message = await waiting;
    expect(message).toMatchObject({ status: "message", role: "user", text: "Continue" });
    const replyTo = message.messageId;
    await acp.callTool({ name: "get_document", arguments: {} });
    expect(chat.state).not.toHaveProperty("lastTool");
    await call("get_document");
    expect(chat.state).toMatchObject({ status: "replying", lastTool: "get_document" });
    expect((await call("send_message", { replyTo: crypto.randomUUID(), text: "wrong" })).error).toBeTruthy();
    expect((await call("send_message", { replyTo, text: "x".repeat(96000), more: true })).error).toContain("limit");
    expect(await call("send_message", { replyTo, text: "First ", more: true })).toEqual({ status: "partial", nextPart: 1 });
    expect(chat.state).toMatchObject({ status: "replying", streaming: true });
    expect((await call("send_message", { replyTo, text: "duplicate" })).error).toBeTruthy();
    expect(await call("send_message", { replyTo, text: "part", part: 1 })).toEqual({ status: "sent" });
    expect(events.flatMap(e => e.message?.text ?? [])).toEqual(["Continue", "First ", "part"]);
    expect((await call("send_message", { replyTo, text: "late" })).error).toBeTruthy();
    const cancelled = call("wait_for_message");
    await until(() => chat.state.status === "waiting");
    expect(chat.cancel(state.ticket)).toBe(false);
    if ("ticket" in chat.state) expect(chat.cancel(chat.state.ticket)).toBe(true);
    expect(await cancelled).toEqual({ status: "cancelled" });
    expect(await call("wait_for_message", { timeoutSeconds: 1 })).toEqual({ status: "timeout" });
    expect(chat.state.status).toBe("expired");
  } finally {
    await client.close();
    await acp.close();
    server.stop();
  }
}, 12000);

test.each(["2025-11-25", "2026-07-28"])("SSE delivery and shutdown over authenticated MCP %s POST", async version => {
  const modern = version === "2026-07-28";
  const server = new WritingServer();
  try {
    const { url, token } = await server.start(async () => ({ result: {} }), 0);
    const chat = server.chat!;
    const wait = () => fetch(url, {
      method: "POST", headers: {
        Authorization: "Bearer " + token, Accept: "application/json, text/event-stream",
        "Content-Type": "application/json", "Mcp-Protocol-Version": version,
        ...(modern && { "Mcp-Name": "wait_for_message", "Mcp-Method": "tools/call" }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "wait_for_message", arguments: {}, _meta: modern ? {
          "io.modelcontextprotocol/protocolVersion": version,
          "io.modelcontextprotocol/clientCapabilities": {},
        } : undefined } }),
    });
    const reading = wait();
    await until(() => chat.state.status === "waiting");
    const state = chat.state;
    if (state.status !== "waiting") throw Error("Missing listener");
    expect(chat.send(state.ticket, "Message on SSE")).toBe(true);
    const response = await reading;
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const wire = await response.text();
    expect(wire).toContain("data:");
    expect(wire).toContain("Message on SSE");
    expect(chat.cancel(state.ticket)).toBe(true);
    const closing = wait().then(r => r.text()).catch(() => undefined);
    await until(() => chat.state.status === "waiting");
    server.stop();
    await closing;
    expect(chat.state.status).toBe("cancelled");
  } finally { server.stop(); }
}, 10000);
