import { contextBridge, ipcRenderer } from "electron";
import type { WritingCall } from "../../shared/writing";

contextBridge.exposeInMainWorld("writing", {
  memory: (session, value) => ipcRenderer.invoke("writing:memory", session, value),
  state: () => ipcRenderer.invoke("writing:state"),
  settings: guide => ipcRenderer.invoke("writing:settings", guide),
  update: input => ipcRenderer.invoke("writing:update", input),
  manual: (key, proof) => ipcRenderer.invoke("writing:manual", key, proof),
  decide: (key, request, grant) => ipcRenderer.invoke("writing:decide", key, request, grant),
  destination: (key, request, target) => ipcRenderer.invoke("writing:destination", key, request, target),
  ready: (key, request, parent) => ipcRenderer.invoke("writing:ready", key, request, parent),
  onStatus(callback) {
    const listener = (_: Electron.IpcRendererEvent, ...args: Parameters<typeof callback>) => callback(...args);
    ipcRenderer.on("writing:status", listener);
    return () => ipcRenderer.removeListener("writing:status", listener);
  },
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
  connect: (key, config, proof) => ipcRenderer.invoke("agent:connect", key, config, proof),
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
