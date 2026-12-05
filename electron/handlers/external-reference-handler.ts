import type { Application } from "../main/application";
import { IPCMain } from "../utilities/ipc-main";
import { WorkspaceRuntime } from "../workspaces/runtime";

export function registerExternalReferenceHandlers(application: Application) {
  const workspace = (event: Electron.IpcMainInvokeEvent) => {
    if (
      event.sender !== application.window?.webContents ||
      event.senderFrame !== event.sender.mainFrame
    )
      throw Error("Review external references in the main HighTex window");
    if (
      !WorkspaceRuntime.profile ||
      WorkspaceRuntime.migrating ||
      WorkspaceRuntime.switching
    )
      throw Error("External reference workspace unavailable");
    return WorkspaceRuntime.profile.id;
  };
  IPCMain.handle("external-references:pending", (event) =>
    application.externalReferences.pending(workspace(event)),
  );
  IPCMain.handle("external-references:dismiss", (event, id: unknown) => {
    application.externalReferences.dismiss(workspace(event), id);
    event.sender.send("external-references:changed");
  });
  IPCMain.handle(
    "external-references:complete",
    (event, id: unknown, result: unknown) => {
      const workspaceId = workspace(event);
      if (
        typeof id !== "string" ||
        !id ||
        id.length > 100 ||
        !result ||
        typeof result !== "object" ||
        !("key" in result || ("error" in result && "retryable" in result))
      )
        throw Error("Invalid reference save result");
      application.externalReferences.complete(
        workspaceId,
        WorkspaceRuntime.profile!.name,
        id,
        result as { key: string } | { error: string; retryable: boolean },
      );
      event.sender.send("external-references:changed");
    },
  );
}
