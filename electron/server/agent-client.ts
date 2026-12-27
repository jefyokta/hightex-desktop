import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { ClientApp, ndJsonStream, PROTOCOL_VERSION, RequestError, type ClientConnection } from "@agentclientprotocol/sdk";
import type { AgentConfig, AgentEvent, AgentResult } from "../../shared/agent";

type Host = {
  url: string;
  issueToken(): string;
  revoke(): void;
  event(event: AgentEvent): void;
  allowOnce(detail: string): Promise<boolean>;
};

/** One process, one active conversation and one revocable MCP credential. */
export class AgentClient {
  private child?: ChildProcessWithoutNullStreams;
  private connection?: ClientConnection;
  private directory?: string;
  private session?: string;
  private token?: string;
  private busy = false;
  private closed = false;
  private cancelling = false;
  private cancelTimer?: ReturnType<typeof setTimeout>;

  constructor(private host: Host) {}

  private clean(text: string) {
    return this.token ? text.split(this.token).join("[redacted]") : text;
  }

  async connect(config: AgentConfig): Promise<AgentResult> {
    if (this.child || this.closed) return "busy";
    try {
      const cwd = this.directory = mkdtempSync(join(tmpdir(), "hightex-agent-"));
      const env = {} as NodeJS.ProcessEnv;
      for (const key of ["PATH", "HOME", "USER", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "SystemRoot",
        "TEMP", "TMP", "TMPDIR", "LANG", "LC_ALL", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME"])
        if (process.env[key]) env[key] = process.env[key];
      const child = this.child = spawn(config.executable, config.args, {
        cwd, env, shell: false, windowsHide: true, stdio: "pipe",
      });
      const lost = () => this.stop(true);
      child.once("error", lost);
      child.stdin.on("error", lost);
      child.stderr.resume();
      child.once("close", () => {
        this.child = undefined;
        lost();
        void rm(cwd, { recursive: true, force: true, maxRetries: 2 }).catch(error => {
          console.warn("Could not remove temporary ACP working directory", error.code);
        });
      });
      const app = new ClientApp()
        .onNotification("session/update", ({params: {sessionId, update}}) => {
          if (this.closed || this.session !== sessionId) return;
          if (update.sessionUpdate === "agent_message_chunk" && update.content.type === "text")
            this.host.event({ type: "text", text: this.clean(update.content.text) });
          if (update.sessionUpdate === "tool_call" || update.sessionUpdate === "tool_call_update")
            this.host.event({ type: "tool", id: this.clean(update.toolCallId),
              title: update.title ? this.clean(update.title) : undefined, status: update.status ?? "pending" });
        })
        .onRequest("session/request_permission", async ({params, signal}) => {
          const once = params.options.find(o => o.kind === "allow_once");
          const valid = () => !this.closed && !this.cancelling && !signal.aborted && params.sessionId === this.session;
          const call = params.toolCall;
          const detail = this.clean([call.title, JSON.stringify(call.rawInput)].filter(Boolean).join("\n"));
          if (once && valid() && detail && detail.length <= 4096 && await this.host.allowOnce(detail) && valid())
            return { outcome: { outcome: "selected" as const, optionId: once.optionId } };
          return { outcome: { outcome: "cancelled" as const } };
        });
      this.connection = app.connect(ndJsonStream(
        Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
        Readable.toWeb(child.stdout) as unknown as ReadableStream<Uint8Array>,
      ));
      void this.connection.closed.then(lost, lost);
      const hello = await this.connection.agent.request("initialize", {
        protocolVersion: PROTOCOL_VERSION, clientCapabilities: {},
        clientInfo: { name: "hightex", version: "1" },
      }, { cancellationSignal: AbortSignal.timeout(20000), stopWaitingOnCancel: true });
      if (hello.protocolVersion !== PROTOCOL_VERSION || !hello.agentCapabilities?.mcpCapabilities?.http) {
        this.stop();
        return "unsupported";
      }
      return await this.newSession();
    } catch (cause) {
      this.stop();
      return this.reason(cause);
    }
  }

  private reason(error: unknown) {
    return error instanceof RequestError && error.code === -32000 ? "login" : "failed";
  }

  async newSession(): Promise<AgentResult> {
    if (!this.connection || this.closed || !this.directory || this.busy) return "busy";
    this.busy = true;
    this.session = undefined;
    try {
      this.token = this.host.issueToken();
      const result = await this.connection.agent.request("session/new", {
        cwd: this.directory,
        mcpServers: [{ type: "http", name: "hightex", url: this.host.url,
          headers: [{ name: "Authorization", value: "Bearer " + this.token }] }],
      }, { cancellationSignal: AbortSignal.timeout(30000), stopWaitingOnCancel: true });
      if (this.closed) return "failed";
      this.session = result.sessionId;
      return "ok";
    } catch (cause) {
      this.stop();
      return this.reason(cause);
    } finally {
      this.busy = false;
    }
  }

  async send(text: string): Promise<AgentResult> {
    if (this.busy || this.closed || !this.session || !this.connection) return "busy";
    this.busy = true;
    try {
      const response = this.connection.agent.request("session/prompt", {
        sessionId: this.session, prompt: [{ type: "text", text }],
      });
      this.host.event({ type: "prompt" });
      const result = await response;
      return result.stopReason === "cancelled" ? "cancelled" : result.stopReason === "end_turn" ? "ok" : "failed";
    } catch (cause) {
      return this.reason(cause);
    } finally {
      clearTimeout(this.cancelTimer);
      this.busy = this.cancelling = false;
    }
  }

  async cancel(): Promise<AgentResult> {
    if (!this.session || !this.connection || !this.busy || this.cancelling) return "busy";
    this.cancelling = true;
    this.cancelTimer = setTimeout(() => this.stop(true), 5000);
    await this.connection.agent.notify("session/cancel", { sessionId: this.session });
    return "ok";
  }

  stop(unexpected = false) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.cancelTimer);
    this.host.revoke();
    this.connection?.close();
    const child = this.child;
    if (child?.pid && child.exitCode === null && !child.signalCode) {
      child.kill();
      setTimeout(() => {
        if (child.exitCode === null && !child.signalCode) child.kill("SIGKILL");
      }, 1500).unref();
    }
    if (unexpected) this.host.event({ type: "closed" });
  }
}
