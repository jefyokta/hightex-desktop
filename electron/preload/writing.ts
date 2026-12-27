import { contextBridge, ipcRenderer } from "electron";
import type { WritingCall } from "../../shared/writing";

contextBridge.exposeInMainWorld("writing", {
  start: (documentId, mode) => ipcRenderer.invoke("writing:start", documentId, mode),
  stop: session => ipcRenderer.invoke("writing:stop", session),
  chatState: key => ipcRenderer.invoke("writing:chat-state", key),
  sendChat: (key, ticket, text) => ipcRenderer.invoke("writing:chat-send", key, ticket, text),
  cancelChat: (key, ticket) => ipcRenderer.invoke("writing:chat-cancel", key, ticket),
  onChat(callback) {
    const listener = (_: Electron.IpcRendererEvent, key: string, event: import("../../shared/writing-chat").ChatEvent) =>
      callback(key, event);
    ipcRenderer.on("writing:chat", listener);
    return () => ipcRenderer.removeListener("writing:chat", listener);
  },
  listen(fn) {
    const listener = async (_event: Electron.IpcRendererEvent, id: string, session: string, call: WritingCall) => {
      const reply = await fn(session, call).catch(() => ({ error: "Editor request failed" }));
      ipcRenderer.send("writing:reply:" + id, reply);
    };
    ipcRenderer.on("writing:call", listener);
    return () => ipcRenderer.removeListener("writing:call", listener);
  },
} satisfies Window["writing"]);

contextBridge.exposeInMainWorld("agent", {
  connect: (key, config) => ipcRenderer.invoke("agent:connect", key, config),
  send: (key, text) => ipcRenderer.invoke("agent:send", key, text),
  cancel: key => ipcRenderer.invoke("agent:cancel", key),
  newSession: key => ipcRenderer.invoke("agent:newSession", key),
  disconnect: key => ipcRenderer.invoke("agent:disconnect", key),
  onEvent(callback) {
    const listener = (_: Electron.IpcRendererEvent, key: string, event: import("../../shared/agent").AgentEvent) =>
      callback(key, event);
    ipcRenderer.on("agent:event", listener);
    return () => ipcRenderer.removeListener("agent:event", listener);
  },
} satisfies Window["agent"]);
