import { dialog } from "electron";
import { ConfigService } from "../service/config-service";
import { LoggerService } from "../service/logger-service";
import { restartApplication } from "../utilities/restart-application";
import { windowsFontSmoothing } from "../utilities/windows-font-smoothing";
import en from "../../src/locales/en.json";
import id from "../../src/locales/id.json";

/** Run before opening any editor. Return true only when quitting for a restart. */
export async function offerFontSmoothing(
  canRestart: () => boolean,
): Promise<boolean> {
  if (process.platform !== "win32") return false;
  try {
    if (await windowsFontSmoothing("read")) return false;
    const locale = ConfigService.getKey("language") === "id" ? id : en;
    const messages = locale.startup_font_smoothing;
    const { response } = await dialog.showMessageBox({
      type: "question",
      title: "HighTex",
      message: messages.title,
      detail: messages.description,
      buttons: [messages.enable, locale.startup_available_updates.later],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (response !== 0) return false;

    try {
      if (!(await windowsFontSmoothing("enable")))
        throw Error("Windows font smoothing is still disabled");
    } catch (error) {
      LoggerService.write(error, "startup:font-smoothing:enable");
      await dialog.showMessageBox({
        type: "warning",
        title: "HighTex",
        message: messages.failed,
        detail: messages.manual,
      });
      return false;
    }

   
    if (canRestart()) {
      try {
        await restartApplication();
        return true;
      } catch (error) {
        LoggerService.write(error, "startup:font-smoothing:restart");
      }
    }
    await dialog.showMessageBox({
      type: "info",
      title: "HighTex",
      message: messages.enabled,
      detail: messages.restart,
    });
  } catch (error) {
    LoggerService.write(error, "startup:font-smoothing");
  }
  return false;
}
