import { BrowserWindow } from "electron";
import { CategoryFormatService } from "../service/category-format-service";
import { CategoryDesktopUpdateRequired } from "../../src/exception/category-package-error";
import { IPCMain } from "../utilities/ipc-main";

/** The main process owns package lifetime across editor windows. */
export class CategoryFormatHandlers {
  static register() {
    IPCMain.handle("hightex:category-format:baseline", (_, id: number) =>
      CategoryFormatService.readBundled(id),
    );
    const categoryProgress = (sender: Electron.WebContents) => (progress: CategoryPackageProgress) => {
      if (!sender.isDestroyed()) sender.send("hightex:category-package:progress", progress);
    };
    IPCMain.handle("hightex:category-package", async (event, digest: string, identity: CategoryPackageIdentity) => {
      try {
        return await CategoryFormatService.read(digest, identity, categoryProgress(event.sender));
      } catch (error) {
        if (error instanceof CategoryDesktopUpdateRequired) return { minDesktopVersion: error.minDesktopVersion };
        throw error;
      }
    });

    const tracked = new WeakSet<Electron.WebContents>();
    IPCMain.handle("hightex:category-format:hold", ({ sender }, pin?: CategoryPackageIdentity) => {
      const catalog = CategoryFormatService.instanceCatalog;
      if (!tracked.has(sender)) {
        tracked.add(sender);
        const id = sender.id;
        const release = () => { void catalog.hold(id); };
        sender.once("destroyed", release);
        sender.on("render-process-gone", release);
        sender.on("did-start-navigation", (_event, _url, inPlace, mainFrame) => {
          if (mainFrame && !inPlace) release();
        });
      }
      return catalog.hold(sender.id, pin);
    });
    CategoryFormatService.onChanged = (categoryId) => {
      const catalog = CategoryFormatService.instanceCatalog;
      for (const { webContents } of BrowserWindow.getAllWindows()) {
        if (webContents.isDestroyed()) continue;
        const held = catalog.categoryFor(webContents.id);
        if (held === categoryId) webContents.send("hightex:category-format:changed");
        if (!held) webContents.send("hightex:categories:changed");
      }
    };

    IPCMain.handle("hightex:category-format:update", async (event, categoryId: number, digest: string) => {
      await CategoryFormatService.apply(categoryId, digest, categoryProgress(event.sender));
    });
    IPCMain.handle("hightex:category-format:latest", async (event, categoryId: number, previous?: CategoryPackageIdentity) => {
      if (!Number.isSafeInteger(categoryId) || categoryId < 1) throw Error("Invalid category ID");
      return CategoryFormatService.latest(categoryId, previous, categoryProgress(event.sender));
    });
    IPCMain.handle("hightex:category-format:pending", (_event, categoryId: number, previous?: CategoryPackageIdentity) =>
      CategoryFormatService.instanceCatalog.pending(categoryId, previous),
    );
  }
}
