import { EditorWindow } from "@main/windows/editor-window";
import { IPCMain } from "@main/utilities/ipc-main";
import { registerWriting } from "./writing-handler";
import { BrowserWindow } from "electron";
import { WorkspaceRuntime } from "../workspaces/runtime";
import type { Application } from "../main/application";
import { isWorkspaceSection, isReviewRoute } from "../../shared/application-navigation";

export class EditorHandler {
  static register(application: Application) {
    registerWriting(application);
    IPCMain.handle("editor:reload-source", async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      const state = window && EditorWindow.getFromWindow(window);
      if (state) await EditorWindow.reloadSource(state);
    });
    IPCMain.handle("editor:locate-source", async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      const state = window && EditorWindow.getFromWindow(window);
      if (state) return EditorWindow.locateSource(state);
    });
    IPCMain.handle(
      "editor:source-file",
      (event, documentId: string, storedPath?: string) => {
        const window = BrowserWindow.fromWebContents(event.sender);
        const state = window && EditorWindow.getFromWindow(window);
        if (!state) return;
        if (
          event.senderFrame?.routingId !== event.sender.mainFrame.routingId ||
          event.senderFrame?.processId !== event.sender.mainFrame.processId ||
          state.document.id !== documentId
        )
          throw Error("forbidden");
        if (storedPath !== undefined && typeof storedPath !== "string")
          throw Error("Invalid document file path");
        state.document.filePath ??= storedPath;
        return state.document.filePath;
      },
    );
    IPCMain.handle(
      "editor:open",
      async (_, docId: string, file?: string, targetRoute?: string) => {
        if (WorkspaceRuntime.switching)
          throw Error("Workspace switch is in progress");
        await EditorWindow.open(docId, file, targetRoute);
      },
    );
    IPCMain.handle("editor:has", (_, docId: string) => {
      return Boolean(EditorWindow.get(docId));
    });
    IPCMain.handle("editor:flush", async (_, docId: string) => {
      await EditorWindow.flush(docId);
    });
    IPCMain.handle("editor:open-profile", async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      if (!window || !EditorWindow.getFromWindow(window))
        throw Error("Open the Profile page from an editor window.");
      await application.openProfile();
    });
    IPCMain.handle(
      "editor:open-workspace-section",
      async (event, section: unknown) => {
        const window = BrowserWindow.fromWebContents(event.sender);
        const state = window && EditorWindow.getFromWindow(window);
        if (!state)
          throw Error("Open workspace sections from an editor window.");
        if (!isWorkspaceSection(section) && !isReviewRoute(section))
          throw Error("Invalid workspace section");
        await application.openWorkspaceSection(section, state.document.id);
      },
    );

    IPCMain.handle(
      "editor:ready",
      async (event, buffer: Uint8Array, source?: Uint8Array) => {
        const window = BrowserWindow.fromWebContents(event.sender);
        const state = window && EditorWindow.getFromWindow(window);
        if (state) await EditorWindow.ready(state, buffer, source);
      },
    );

    IPCMain.handle(
      "editor:save",
      (
        event,
        buffer: Uint8Array,
        fileName: string,
        mode: DocumentSaveMode = "save",
      ) => {
        if (mode !== "save" && mode !== "save-as")
          throw Error("Invalid document save mode");
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) return;
        const state = EditorWindow.getFromWindow(win);
        if (!state) return;
        return EditorWindow.save(state, buffer, fileName, mode);
      },
    );
  }
}
