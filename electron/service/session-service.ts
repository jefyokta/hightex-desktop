import Store from "electron-store";
import { app, safeStorage } from "electron";
import fs from "node:fs";
import path from "node:path";
import { ServerUrl } from "../url/server-url";
import { WorkspaceRuntime } from "../workspaces/runtime";
import { ProfileService } from "./profile-service";
import { cloudProfileFromUser } from "../clients/cloud-profile";
import { WorkspaceRegistry } from "../workspaces/registry";

export class SessionService {
  private static cachedToken: string | null = null;
  private static expiryTimer?: ReturnType<typeof setTimeout>;
  static onCredentialsLost?: () => void;
  private static rejectedToken?: string;

  static rejected(token: string) {
    if (!token || this.cachedToken !== token) return;
    this.rejectedToken = token;
    this.onCredentialsLost?.();
  }

  static authorizedToken() {
    const token = this.getToken();
    return token !== this.rejectedToken ? token : undefined;
  }
  static onExpired?: () => void;
  private static armExpiry(value: string) {
    clearTimeout(this.expiryTimer);
    const remaining = Date.parse(value) - Date.now();
    if (!Number.isFinite(remaining)) return;
    this.expiryTimer = setTimeout(
      () => {
        if (Date.parse(value) > Date.now()) this.armExpiry(value);
        else {
          this.clear();
          this.onExpired?.();
        }
      },
      Math.max(1, Math.min(remaining, 2147483647)),
    );
    this.expiryTimer.unref?.();
  }
  private static store = new Store<{
    "session.user"?: User | RawUser;
    "session.expiresAt"?: string;
    "session.serverUrl"?: string;
    "session.browser"?: PendingBrowserLogin;
  }>();

  private static get tokenPath(): string {
    return path.join(app.getPath("userData"), "session.bin");
  }

  static getToken(): string | undefined {
    if (
      WorkspaceRuntime.profile &&
      !WorkspaceRuntime.migrating &&
      WorkspaceRuntime.profile.type === "local"
    )
      return undefined;
    const expiry = this.store.get("session.expiresAt") as string | undefined;
    const server = this.store.get("session.serverUrl") as string | undefined;
    const tokenServer = server ?? WorkspaceRuntime.profile?.serverUrl;
    if (
      (expiry && Date.parse(expiry) <= Date.now()) ||
      (tokenServer && tokenServer !== ServerUrl.instance.api.href)
    ) {
      this.clear();
      this.onExpired?.();
      return undefined;
    }
    if (expiry) this.armExpiry(expiry);
    if (this.cachedToken) return this.cachedToken;

    try {
      const enc = fs.readFileSync(this.tokenPath);
      this.cachedToken = safeStorage.decryptString(enc);
      return this.cachedToken;
    } catch {
      this.deleteToken();
      return undefined;
    }
  }

  static setToken(token: string): void {
    if (!this.canEncrypt()) {
      throw new Error("OS doesnt support encryption");
    }
    fs.writeFileSync(this.tokenPath, safeStorage.encryptString(token), {
      mode: 0o600,
    });
    this.onCredentialsLost?.();
    this.rejectedToken = undefined;
    this.cachedToken = token;
  }

  static deleteToken(): void {
    this.onCredentialsLost?.();
    this.rejectedToken = undefined;
    this.cachedToken = null;
    fs.rmSync(this.tokenPath, { force: true });
  }

  static setExpiry(expiresAt: string) {
    this.store.set("session.expiresAt", expiresAt);
    this.armExpiry(expiresAt);
    this.store.set("session.serverUrl", ServerUrl.instance.api.href);
  }

  /** Store a signed-in session inside another workspace directory before switch/restart. */
  static saveForWorkspace(
    directory: string,
    user: User,
    token: string,
    expiresAt: string,
  ) {
    if (!this.canEncrypt()) throw new Error("OS doesnt support encryption");
    fs.mkdirSync(directory, { recursive: true });
    const store = new Store<{
      "session.user"?: User;
      "session.expiresAt"?: string;
      "session.serverUrl"?: string;
      "session.browser"?: PendingBrowserLogin;
    }>({ cwd: directory });
    store.set("session.user", user);
    store.set("session.expiresAt", expiresAt);
    store.set("session.serverUrl", ServerUrl.instance.api.href);
    store.delete("session.browser");
    fs.writeFileSync(
      path.join(directory, "session.bin"),
      safeStorage.encryptString(token),
      { mode: 0o600 },
    );
  }
  static pendingBrowser() {
    return this.store.get("session.browser");
  }
  static setPendingBrowser(value?: PendingBrowserLogin) {
    if (value) this.store.set("session.browser", value);
    else this.store.delete("session.browser");
  }

  static getUser(): User | undefined {
    if (
      WorkspaceRuntime.profile &&
      !WorkspaceRuntime.migrating &&
      WorkspaceRuntime.profile.type === "local"
    )
      return undefined;
    const user = this.store.get("session.user");
    if (user && !("role" in user)) {
      (user as User).role = user.roles?.[0]?.name ?? null;
    }
    return user as User | undefined;
  }

  static setUser(user: RawUser | User): void {
    if (!("role" in user)) {
      (user as User).role = user.roles?.[0]?.name ?? null;
    }
    const workspace = WorkspaceRuntime.profile;
    if (
      workspace?.type === "cloud" &&
      workspace.accountId === String(user.id) &&
      WorkspaceRuntime.root &&
      WorkspaceRuntime.serverUrl &&
      workspace.accountEmail !== user.email
    ) {
      WorkspaceRuntime.profile = new WorkspaceRegistry(
        WorkspaceRuntime.root,
        WorkspaceRuntime.serverUrl,
      ).bindAccount(String(user.id), user.email);
    }
    const profile =
      workspace?.type === "cloud" && workspace.accountId === String(user.id)
        ? cloudProfileFromUser(user as User, ProfileService.getCloudProfile())
        : undefined;
    this.store.set("session.user", user);
    if (profile) ProfileService.setCloudProfile(profile);
  }

  static clearUser(): void {
    this.onCredentialsLost?.();
    this.store.delete("session.user");
  }

  static clear(): void {
    clearTimeout(this.expiryTimer);
    this.deleteToken();
    this.clearUser();
    this.store.delete("session.expiresAt");
    this.store.delete("session.serverUrl");
  }

  static canEncrypt(): boolean {
    if (!safeStorage.isEncryptionAvailable()) return false;
    if (
      process.platform === "linux" &&
      safeStorage.getSelectedStorageBackend() === "basic_text"
    ) {
      return false;
    }
    return true;
  }
}
