import { createServer, type Server } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { WritingChat } from "./writing-chat";
import type { ChatEvent } from "../../shared/writing-chat";
import { writingRegistry, type Dispatch } from "./writing-tools";
import { allowsWritingTool, type WritingMode } from "../../shared/writing";

export class WritingServer {
  readonly session = randomUUID();
  private server?: Server;
  private agentToken?: string;
  private closeHandlers?: () => void;
  private chatSession?: WritingChat;

  constructor(private onChat: (event: ChatEvent) => void = () => {}, private valid = () => true) {}

  get chat() { return this.chatSession; }

  issueAgentToken() {
    if (!this.server) throw Error("MCP unavailable");
    return this.agentToken = randomBytes(32).toString("hex");
  }

  revokeAgent() {
    this.agentToken = undefined;
  }

  async start(dispatch: Dispatch, port = 23121, mode: WritingMode = "interactive") {
    if (this.server) throw Error("MCP already enabled");
    const token = randomBytes(32).toString("hex");
    const chat = this.chatSession = new WritingChat(this.onChat, this.valid);
    const invoke: Dispatch = async call => {
      if (!this.valid() || !allowsWritingTool(mode, call.name)) return { error: "Tool unavailable in this session" };
      return dispatch(call);
    };
    const create = (responseMode: "auto" | "sse") => createMcpHandler(({ requestInfo }) => {
      // The standalone ACP process has a separate credential and conversation.
      if (!requestInfo || requestInfo.headers.get("authorization") !== "Bearer " + token)
        return writingRegistry(invoke, mode);
      const registry = writingRegistry(call => {
        chat.observeTool(call.name);
        return invoke(call);
      }, mode);
      chat.register(registry, requestInfo);
      return registry;
    }, { maxRequestBodySize: 6_500_000, responseMode });
    const normal = create("auto");
    const streaming = create("sse");
    const handle = toNodeHandler(normal);
    const wait = toNodeHandler(streaming);
    this.closeHandlers = () => { void normal.close(); void streaming.close(); };
    const server = createServer((req, res) => {
      const end = (status: number) => { res.writeHead(status).end(); };
      const host = "127.0.0.1:" + req.socket.localPort;
      res.setHeader("Cache-Control", "no-store");
      if (this.server !== server || req.headers.host !== host ||
          (req.headers.origin !== undefined && req.headers.origin !== "http://" + host)) return end(403);
      if (req.url !== "/mcp") return end(404);
      if (req.headers.authorization !== "Bearer " + token &&
          (!this.agentToken || req.headers.authorization !== "Bearer " + this.agentToken)) return end(401);
      // Newer MCP clients send Mcp-Name. The SDK already streams legacy POST responses.
      const serve = req.headers["mcp-name"] === "wait_for_message" ? wait : handle;
      void serve(req, res).catch(() => res.headersSent ? res.destroy() : end(500));
    });
    this.server = server;
    server.requestTimeout = 30000;
    server.headersTimeout = 5000;
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
    const address = server.address();
    if (!address || typeof address === "string" || this.server !== server) {
      server.close();
      throw Error("MCP unavailable");
    }
    return { url: "http://127.0.0.1:" + address.port + "/mcp", token, session: this.session };
  }

  stop() {
    this.chatSession?.close();
    this.chatSession = undefined;
    this.closeHandlers?.();
    this.closeHandlers = undefined;
    this.revokeAgent();
    const server = this.server;
    this.server = undefined;
    server?.close();
    server?.closeAllConnections();
  }
}
