import { BrowserWindow, type IpcMainInvokeEvent } from "electron";
import type { Application } from "../main/application";
import { restartApplication } from "../utilities/restart-application";
import { IPCMain } from "../utilities/ipc-main";

export class ApplicationHandler {
  static register(application: Application) {
    IPCMain.handle("application:restart", (event: IpcMainInvokeEvent) => {
      if (
        BrowserWindow.fromWebContents(event.sender) !== application.window ||
        event.senderFrame !== event.sender.mainFrame
      )
        throw Error("Only the main window can restart the application.");
      return restartApplication();
    });
  }
}
