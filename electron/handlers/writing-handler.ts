import { app, BrowserWindow, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from "electron";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { IPCMain } from "../utilities/ipc-main";
import { EditorWindow } from "../windows/editor-window";
import { WorkspaceRuntime } from "../workspaces/runtime";
import { SessionService } from "../service/session-service";
import { DocumentAgent, registerAgent } from "./agent-handler";
import { McpPreferences } from "./mcp-settings";
import { WritingServer } from "../server/writing-server";
import type { Application } from "../main/application";
import { writingModes, type WritingMode, type WritingReply } from "../../shared/writing";
import { proofSchema, type Access, type McpStatus, type Peer } from "../../shared/mcp";

const grantSchema = z.strictObject({
  proof: proofSchema, mode: z.enum(writingModes),
});

export function registerWriting(application: Pick<Application, "window" | "openMcpSettings">, port?: number) {
  let agent: DocumentAgent | undefined;
  registerAgent(() => agent);
  let active: WritingServer | undefined;
  let status: McpStatus | undefined;
  let verified: { request: string; mode: WritingMode } | undefined;
  let preferences: McpPreferences | undefined;
  let revoke: ((result?: Access["result"]) => void) | undefined;
  const stop = () => revoke?.();
  app.on("will-quit", stop);
  WorkspaceRuntime.onSwitch = stop;
  SessionService.onCredentialsLost = () => {
    if (preferences?.profile.type === "cloud") revoke?.("expired");
  };

  function context(event: IpcMainInvokeEvent) {
    const window = BrowserWindow.fromWebContents(event.sender);
    const profile = WorkspaceRuntime.profile;
    const document = window && EditorWindow.getFromWindow(window)?.document;
    if (!profile || WorkspaceRuntime.switching || !window || event.senderFrame !== event.sender.mainFrame ||
        (!document && window !== application.window)) throw Error("mcp.unavailable");
    if (!preferences || preferences.profile.id !== profile.id || preferences.profile.type !== profile.type ||
        preferences.profile.accountId !== profile.accountId) {
      stop();
      preferences = new McpPreferences(profile, stop);
    }
    return { window, document, prefs: preferences };
  }

  function owned(event: IpcMainInvokeEvent, key: string) {
    const { prefs } = context(event);
    if (!agent?.owns(event, key) || !active || !status) throw Error("mcp.expired");
    return { prefs, server: active, state: status };
  }
  const broadcast = (reason?: Access["result"]) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && (window === application.window || EditorWindow.getFromWindow(window)))
        window.webContents.send("writing:status", status, reason);
    }
  };
  IPCMain.handle("writing:memory", (event, session: string, value?: unknown) => {
    const { prefs, state, server } = owned(event, session);
    if (!server.access.live()) throw Error("mcp.expired");
    return prefs.memory(state.documentId, value);
  });
  IPCMain.handle("writing:state", event => context(event).prefs.state(status));
  IPCMain.handle("writing:settings", (event, guide: unknown) => {
    if (!context(event).document) throw Error("mcp.unavailable");
    return application.openMcpSettings(guide === true);
  });
  IPCMain.handle("writing:update", (event, input: unknown) => {
    const { window, prefs, document } = context(event);
    if (document && (!input || typeof input !== "object" || !("type" in input) ||
        (input.type !== "client" && (input.type !== "password" || prefs.owner.configured)))) throw Error("mcp.unavailable");
    return prefs.update(window, input, active?.session);
  });

  let bind: (window: BrowserWindow, id: string) => void;
  IPCMain.handle("writing:start", async (event, documentId: string, mode: WritingMode = "readOnly") => {
    const { window, document, prefs } = context(event);
    if (!document || document.id !== documentId || !writingModes.includes(mode)) throw Error("mcp.unavailable");
    if (active) throw Error("mcp.busy");
    const pending = new Set<() => void>();
    let target = window;
    let id = documentId;
    const valid = () => active === server && !target.isDestroyed() && !target.webContents.isDestroyed() &&
      EditorWindow.get(id) === target && prefs.valid();
    const server: WritingServer = new WritingServer(
      event => { if (valid()) target.webContents.send("writing:chat", server.session, event); }, valid,
    );
    active = server;
    const loading = (navigation: Electron.WebContentsDidStartNavigationEventParams) => {
      if (navigation.isMainFrame && !navigation.isSameDocument) close();
    };
    const close = () => finish();
    const detach = () => {
      target.removeListener("closed", close);
      if (!target.isDestroyed()) {
        target.webContents.removeListener("did-start-navigation", loading);
        target.webContents.removeListener("render-process-gone", close);
      }
    };
    const finish = (reason: Access["result"] = "revoked") => {
      if (active !== server) return;
      active = revoke = status = verified = undefined;
      if (reason === "network") prefs.networkChanged = true;
      detach();
      for (const cancel of pending) cancel();
      agent?.stop();
      agent = undefined;
      server.stop(reason);
      broadcast(reason);
    };
    const verify = async (input: unknown) => {
      const proof = proofSchema.safeParse(input);
      if (!proof.success || !valid()) throw Error("mcp.expired");
      await prefs.owner.verify(proof.data);
      if (!valid()) throw Error("mcp.expired");
    };
    bind = (next, destination) => {
      detach();
      target = next;
      id = destination;
      target.once("closed", close);
      target.webContents.on("did-start-navigation", loading);
      target.webContents.once("render-process-gone", close);
      agent = new DocumentAgent(target, server, verify, close, valid);
    };
    revoke = finish;
    bind(window, documentId);
    const record = (peer: Peer, result: Access["result"]) => {
      try {
        prefs.history.record({ ...peer, result, mode: server.access.mode, at: Date.now(),
          url: peer.kind === "acp" ? server.agentUrl : connectionUrl });
      } catch { console.error("Could not save MCP access history"); }
    };
    let connectionUrl = "";
    try {
      const tls = await prefs.tls();
      if (!valid()) throw Error("mcp.expired");
      const connection = await server.start(call => new Promise<WritingReply>(resolve => {
        if (!valid() || pending.size >= 8) return resolve({ error: "Editor unavailable or busy" });
        const sender = target.webContents;
        const request = randomUUID();
        const channel = "writing:reply:" + request;
        const finishCall = (result: WritingReply) => {
          clearTimeout(timer);
          pending.delete(cancel);
          ipcMain.removeListener(channel, answer);
          resolve(result);
        };
        const cancel = () => finishCall({ error: "Editor disconnected or timed out. Check draft status." });
        const answer = (response: IpcMainEvent, result: WritingReply) => {
          if (response.sender !== sender || response.senderFrame !== sender.mainFrame) return;
          if (valid() && server.access.live()) finishCall(result);
          else cancel();
        };
        const timer = setTimeout(cancel, 30000);
        pending.add(cancel);
        ipcMain.on(channel, answer);
        try { sender.send("writing:call", request, server.session, call); }
        catch { cancel(); }
      }), port, mode, {
        settings: prefs.settings, registrations: prefs.store, tls, revoke: finish,
        changed(peer, result) {
          if (peer && result) record(peer, result);
          if (result === "connected" && peer?.kind === "oauth") {
            try { prefs.rememberConnection(); } catch { console.error("Could not save MCP client preference"); }
          }
          if (active === server && status) {
            status.peer = peer;
            status.connected = result === "connected";
            status.expires = server.access.expires;
            broadcast();
          }
        },
        approval(data, denied, timeout) {
          if (denied) record(denied, timeout ? "timeout" : "denied");
          if (active !== server || !status) return;
          verified = undefined;
          status.pending = data;
          status.transfer = undefined;
          broadcast(timeout ? "timeout" : undefined);
          if (!target.isDestroyed()) target.flashFrame(!!data);
        },
      });
      if (!valid()) throw Error("mcp.expired");
      connectionUrl = connection.url;
      status = { ...connection, documentId, mode };
      broadcast();
      return connection;
    } catch (cause) {
      finish();
      throw cause;
    }
  });

  IPCMain.handle("writing:manual", async (event, key: string, input: unknown) => {
    const { prefs, server } = owned(event, key);
    const proof = proofSchema.safeParse(input);
    if (!proof.success || server.auth.busy) throw Error("mcp.busy");
    await prefs.owner.verify(proof.data);
    return owned(event, key).server.auth.manual();
  });
  IPCMain.handle("writing:decide", async (event, key: string, request: string, input?: unknown) => {
    const { prefs, server, state } = owned(event, key);
    if (!state.pending || state.pending.request !== request) throw Error("mcp.timeout");
    if (!input) return server.auth.decide(request, false);
    const grant = grantSchema.safeParse(input);
    if (!grant.success || state.transfer) throw Error("mcp.invalid");
    const { proof, mode } = grant.data;
    await prefs.owner.verify(proof);
    owned(event, key);
    if (server.auth.approval?.request !== request) throw Error("mcp.timeout");
    verified = { request, mode };
  });
  IPCMain.handle("writing:destination", (event, key: string, request: string, target: string) => {
    const { server, state } = owned(event, key);
    if (!verified || verified.request !== request || server.auth.approval?.request !== request)
      throw Error("mcp.timeout");
    if (typeof target !== "string" || !EditorWindow.get(target) ||
        (target !== state.documentId && verified.mode !== "workspace")) throw Error("mcp.invalid");
    state.transfer = { ...verified, target };
    verified = undefined;
    broadcast();
  });
  IPCMain.handle("writing:ready", (event, key: string, request: string, parent?: string) => {
    const { window, document, prefs } = context(event);
    const transfer = status?.transfer;
    if (!active || !status || !transfer || !document || active.session !== key || transfer.request !== request ||
        active.auth.approval?.request !== request || document.id !== transfer.target || !prefs.valid() ||
        (document.id !== status.documentId && parent !== status.documentId)) throw Error("mcp.expired");
    if (active.auth.approval.until <= Date.now()) throw Error("mcp.timeout");
    bind(window, document.id);
    status.documentId = document.id;
    status.mode = active.access.mode = transfer.mode;
    active.auth.decide(request, true);
  });

  const chat = (event: IpcMainInvokeEvent, session: string) => {
    const { server } = owned(event, session);
    if (!server.chat) throw Error("mcp.expired");
    return server.chat;
  };
  IPCMain.handle("writing:chat-state", (event, session: string) => chat(event, session).state);
  IPCMain.handle("writing:chat-send", (event, session: string, ticket: string, text: unknown) =>
    chat(event, session).send(ticket, text));
  IPCMain.handle("writing:chat-cancel", (event, session: string, ticket: string) => chat(event, session).cancel(ticket));
  IPCMain.handle("writing:stop", (event, key: string) => {
    if (agent?.owns(event, key)) stop();
  });
}
