import { app, BrowserWindow, ipcMain, type IpcMainEvent } from "electron";
import { randomUUID } from "node:crypto";
import { IPCMain } from "../utilities/ipc-main";
import { EditorWindow } from "../windows/editor-window";
import { WorkspaceRuntime } from "../workspaces/runtime";
import { DocumentAgent, registerAgent } from "./agent-handler";
import { WritingServer } from "../server/writing-server";
import { writingModes, type WritingMode, type WritingReply } from "../../shared/writing";

export function registerWriting(port?: number) {
  let agent: DocumentAgent | undefined;
  registerAgent(() => agent);
  let active: WritingServer | undefined;
  let revoke: (() => void) | undefined;
  app.on("will-quit", () => revoke?.());

  IPCMain.handle("writing:start", async (event, documentId: string, mode: WritingMode = "interactive") => {
    if (!writingModes.includes(mode)) throw Error("Invalid MCP access mode");
    const sender = event.sender;
    const window = BrowserWindow.fromWebContents(sender);
    const owner = window && EditorWindow.getFromWindow(window);
    const workspace = WorkspaceRuntime.profile?.id;
    if (!workspace || !owner || owner.document.id !== documentId || !window || event.senderFrame !== sender.mainFrame ||
        WorkspaceRuntime.switching || active) throw Error("MCP unavailable or already running");
    const pending = new Set<() => void>();
    const server: WritingServer = new WritingServer(
      event => sender.send("writing:chat", server.session, event), () => valid(),
    );
    active = server;
    const valid = () => active === server && !sender.isDestroyed() &&
      !WorkspaceRuntime.switching && WorkspaceRuntime.profile?.id === workspace &&
      EditorWindow.get(owner.document.id) === window;
    const stop = () => {
      if (active !== server) return;
      active = revoke = undefined;
      agent?.stop();
      agent = undefined;
      window.removeListener("closed", stop);
      sender.removeListener("did-start-navigation", loading);
      sender.removeListener("render-process-gone", stop);
      for (const cancel of pending) cancel();
      server.stop();
    };
    const loading = (navigation: Electron.WebContentsDidStartNavigationEventParams) => {
      if (navigation.isMainFrame && !navigation.isSameDocument) stop();
    };
    revoke = stop;
    window.once("closed", stop);
    sender.on("did-start-navigation", loading);
    sender.once("render-process-gone", stop);
    try {
      const connection = await server.start(call => new Promise<WritingReply>(resolve => {
        if (!valid() || pending.size >= 8) return resolve({ error: "Editor unavailable or busy" });
        const id = randomUUID();
        const channel = "writing:reply:" + id;
        const finish = (result: WritingReply) => {
          clearTimeout(timer);
          pending.delete(cancel);
          ipcMain.removeListener(channel, answer);
          resolve(result);
        };
        const cancel = () => finish({ error: "Editor disconnected or timed out. Check draft status." });
        const answer = (response: IpcMainEvent, result: WritingReply) => {
          if (response.sender !== sender || response.senderFrame !== sender.mainFrame) return;
          if (valid()) finish(result);
          else cancel();
        };
        const timer = setTimeout(cancel, 30000);
        pending.add(cancel);
        ipcMain.on(channel, answer);
        try { sender.send("writing:call", id, server.session, call); }
        catch { cancel(); }
      }), port, mode);
      if (!valid()) throw Error("MCP session expired");
      agent = new DocumentAgent(window, server, connection.url, valid);
      return connection;
    } catch (cause) {
      stop();
      throw cause;
    }
  });
  const chat = (event: Electron.IpcMainInvokeEvent, session: string) => {
    if (!agent?.owns(event, session) || !active?.chat) throw Error("Writing session expired");
    return active.chat;
  };
  IPCMain.handle("writing:chat-state", (event, session: string) => chat(event, session).state);
  IPCMain.handle("writing:chat-send", (event, session: string, ticket: string, text: unknown) =>
    chat(event, session).send(ticket, text));
  IPCMain.handle("writing:chat-cancel", (event, session: string, ticket: string) =>
    chat(event, session).cancel(ticket));
  IPCMain.handle("writing:stop", (event, session: string) => {
    if (agent?.owns(event, session)) revoke?.();
  });
}
