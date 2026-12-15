import { HasStorage } from "../concerns/has-storage";

export class InstallationInfoService extends HasStorage<{
  installedAt?: string;
}> {
  protected storageName: string = "install";

  isFirstInstall() {
    return !!this.storage.get()?.installedAt;
  }
  assignFistInstall() {
    const current = this.storage.get() ?? {};
    this.storage.set({
      ...current,
      installedAt: new Date().toISOString(),
    });
  }
}
