import { AsyncLocalStorage } from "node:async_hooks";
import { createServer, type Server, type RequestListener } from "node:http";
import { createServer as createHttps } from "node:https";
import { randomUUID } from "node:crypto";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { WritingChat } from "./writing-chat";
import type { ChatEvent } from "../../shared/writing-chat";
import { writingRegistry, type Dispatch } from "./writing-tools";
import { allowsWritingTool, type WritingMode } from "../../shared/writing";
import { defaults, endpoint, privateIPv4, type Access, type McpSettings } from "../../shared/mcp";
import { McpAuthorization } from "./mcp/authorization";
import { McpSessionManager } from "./mcp/session";
import { McpNetwork } from "./mcp/network";
import type { McpStorage } from "./mcp/storage";

type Options = {
  registrations?: McpStorage;
  settings?: McpSettings;
  tls?: { cert: string; key: string };
  changed?: ConstructorParameters<typeof McpSessionManager>[2];
  approval?: ConstructorParameters<typeof McpAuthorization>[2];
  revoke?: (reason: Access["result"]) => void;
};

export class WritingServer {
  readonly session = randomUUID();
  private listeners = new Set<Server>();
  private closeHandlers?: () => void;
  private network = new McpNetwork();
  private unwatch?: () => void;
  private stopped = false;
  chat?: WritingChat;
  access!: McpSessionManager;
  auth!: McpAuthorization;
  agentUrl = "";

  constructor(private onChat: (event: ChatEvent) => void = () => {}, private valid = () => true) {}

  private async listen(host: string, port: number, handler: RequestListener, tls?: Options["tls"]) {
    const server = tls ? createHttps(tls, handler) : createServer(handler);
    this.listeners.add(server);
    server.requestTimeout = 30000;
    server.headersTimeout = 5000;
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => {
        server.off("error", reject);
        resolve();
      });
    });
    const address = server.address();
    if (!address || typeof address === "string" || this.stopped) {
      server.close();
      throw Error("mcp.expired");
    }
    return address.port;
  }

  async start(dispatch: Dispatch, port?: number, mode: WritingMode = "readOnly", options: Options = {}) {
    if (this.stopped || this.access) throw Error("mcp.busy");
    const settings = { ...(options.settings ?? defaults) };
    const { lan } = settings;
    const secure = lan ? settings.lanHttps : settings.localHttps;
    if (secure && !options.tls) throw Error("mcp.badCertificate");
    if (!this.network.matches(lan)) throw Error("mcp.network");
    const revoke = (reason: Access["result"]) => options.revoke ? options.revoke(reason) : this.stop(reason);
    const access = this.access = new McpSessionManager(mode, settings, options.changed ?? (() => {}),
      () => revoke("expired"), this.valid);
    const chat = this.chat = new WritingChat(this.onChat, () => access.live());
    const transport = new AsyncLocalStorage<AbortSignal>();
    const create = (responseMode: "auto" | "sse") => createMcpHandler(({ requestInfo }) => {
      const header = requestInfo?.headers.get("authorization") ?? "";
      const external = access.peer?.kind !== "acp";
      const invoke: Dispatch = async call => {
        if (!access.accepts(header) || !allowsWritingTool(access.mode, call.name))
          return { error: "Tool unavailable in this session" };
        if (external) chat.observeTool(call.name);
        return dispatch(call);
      };
      const registry = writingRegistry(invoke, access.mode);
      if (external && requestInfo && access.accepts(header)) chat.register(registry, requestInfo, transport.getStore());
      return registry;
    }, { maxRequestBodySize: 6_500_000, responseMode });
    const normal = create("auto");
    const streaming = create("sse");
    const handle = toNodeHandler(normal);
    const wait = toNodeHandler(streaming);
    this.closeHandlers = () => { void normal.close(); void streaming.close(); };
    const separate = secure || !!lan;
    const listener = (agent: boolean): RequestListener => (req, res) => {
      const end = (status: number) => { res.writeHead(status).end(); };
      const tls = !agent && secure;
      // The shared loopback listener supports interactive authorization. The
      // ACP-only listener and plaintext LAN never advertise or serve OAuth.
      const interactive = tls || !separate;
      const host = (agent ? "127.0.0.1" : lan?.ip ?? (tls ? "localhost" : "127.0.0.1")) + ":" + req.socket.localPort;
      const origin = (tls ? "https://" : "http://") + host;
      res.setHeader("Cache-Control", "no-store");
      if (!this.auth || this.stopped || !this.valid() || req.headers.host !== host ||
          (req.headers.origin !== undefined && req.headers.origin !== origin) ||
          !req.url?.startsWith("/") || req.url.startsWith("//")) return end(403);
      const ip = req.socket.remoteAddress ?? "";
      if (!agent && lan) {
        if (!privateIPv4(ip) || req.socket.localAddress !== lan.ip) return end(403);
        if (!this.network.matches(lan)) { revoke("network"); return; }
      }
      const failed = () => res.headersSent ? res.destroy() : end(500);
      if (req.url !== "/mcp") {
        if (!interactive) return end(404);
        void this.auth.handle(req, res).catch(failed);
        return;
      }
      if (!access.authenticate(req.headers.authorization, ip, req.headers["user-agent"], separate ? agent : undefined)) {
        res.setHeader("WWW-Authenticate", interactive
          ? `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="mcp"` : "Bearer");
        return end(401);
      }
      const serve = req.headers["mcp-name"] === "wait_for_message" ? wait : handle;
      const request = new AbortController();
      res.once("close", () => { if (!res.writableFinished) request.abort(); });
      void transport.run(request.signal, () => serve(req, res)).catch(failed);
    };
    try {
      settings.httpPort = await this.listen("127.0.0.1", port ?? settings.httpPort, listener(true));
      this.agentUrl = `http://127.0.0.1:${settings.httpPort}/mcp`;
      if (separate) {
        const bound = await this.listen(lan?.ip ?? "127.0.0.1", secure ? settings.httpsPort : settings.httpPort,
          listener(false), secure ? options.tls : undefined);
        if (secure) settings.httpsPort = bound;
      }
      const url = endpoint(settings);
      this.auth = new McpAuthorization(access, url, options.approval ?? (() => {}), undefined, options.registrations);
      this.unwatch = this.network.watch(lan, () => revoke("network"));
      return { url, session: this.session };
    } catch (cause) {
      this.stop();
      throw cause;
    }
  }

  stop(reason: Access["result"] = "revoked") {
    if (this.stopped) return;
    this.stopped = true;
    this.unwatch?.();
    this.auth?.close();
    this.access?.close(reason);
    this.chat?.close();
    this.chat = undefined;
    this.closeHandlers?.();
    for (const server of this.listeners) {
      server.close();
      server.closeAllConnections();
    }
    this.listeners.clear();
  }
}
