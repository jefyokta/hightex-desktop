import { createHash } from "node:crypto";
import { app, dialog, safeStorage, type BrowserWindow } from "electron";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { agentMemory, clientChoice, defaults, endpoint, mcpSettings, settingAction, type McpState, type McpStatus } from "../../shared/mcp";
import { McpCertificates } from "../server/mcp/certificates";
import { McpNetwork } from "../server/mcp/network";
import { nativeAvailable, verifyNative } from "../server/mcp/native";
import { McpOwnerVerification, confirmCloud } from "../server/mcp/owner";
import { McpStorage, McpAccessHistory } from "../server/mcp/storage";
import { SessionService } from "../service/session-service";
import { WorkspaceRuntime } from "../workspaces/runtime";
import { workspaceHost } from "../workspaces/identity";

export class McpPreferences {
  readonly store: McpStorage;
  private network = new McpNetwork();
  private updating = false;
  readonly owner: McpOwnerVerification;
  readonly certificates: McpCertificates;
  readonly history: McpAccessHistory;
  client?: McpState["client"];
  settings = defaults;
  networkChanged = false;

  constructor(readonly profile: WorkspaceProfile, private revoke: () => void) {
    workspaceHost(profile.id);
    this.store = new McpStorage(join(app.getPath("home"), ".hightex", "mcp", profile.id));
    this.client = clientChoice.optional().parse(this.store.read("client.json"));
    this.settings = mcpSettings.parse(this.store.read("settings.json") ?? defaults);
    this.networkChanged = !this.network.matches(this.settings.lan);
    this.history = new McpAccessHistory(this.store);
    const account = createHash("sha256").update(JSON.stringify([profile.serverUrl, profile.accountId])).digest("hex");
    this.owner = new McpOwnerVerification(this.store, verifyNative, profile.type === "cloud" ? async password => {
      const token = this.cloudToken();
      if (!token || !profile.accountId || !profile.serverUrl || profile.serverUrl !== WorkspaceRuntime.serverUrl) throw Error("mcp.expired");
      try {
        await confirmCloud(WorkspaceRuntime.serverUrl, profile.accountId, token, password);
      } catch (cause) {
        if (cause instanceof Error && cause.message === "mcp.expired" && this.cloudToken() === token)
          SessionService.rejected(token);
        throw cause;
      }
      if (this.cloudToken() !== token) throw Error("mcp.expired");
    } : undefined, profile.type === "cloud" ? "device-" + account + ".json" : "owner.json");
    this.certificates = new McpCertificates(this.store, () => {
      if (!SessionService.canEncrypt()) throw Error("mcp.noVault");
      return safeStorage;
    });
  }

  private cloudToken() {
    return this.profile.serverUrl === WorkspaceRuntime.serverUrl && this.profile.accountId && String(SessionService.getUser()?.id) === this.profile.accountId
      ? SessionService.authorizedToken() : undefined;
  }
  valid() {
    const current = WorkspaceRuntime.profile;
    return !WorkspaceRuntime.switching && current?.id === this.profile.id && current.type === this.profile.type &&
      (current.type === "local" || current.accountId === this.profile.accountId && !!this.cloudToken());
  }
  rememberConnection() {
    if (this.client) this.store.save("connected.json", { client: this.client, url: endpoint(this.settings) });
  }
  memory(documentId: string, value?: unknown) {
    const key = createHash("sha256").update(JSON.stringify([
      this.profile.serverUrl, this.profile.accountId, documentId,
    ])).digest("hex");
    const name = "memory-" + key + ".json";
    if (value === undefined) return agentMemory.parse(this.store.read(name) ?? "");
    const next = agentMemory.parse(value);
    if (next) this.store.save(name, next);
    else this.store.remove(name);
    return next;
  }

  state(active?: McpStatus): McpState {
    const last = this.store.read("connected.json") as { client?: string; url?: string } | undefined;
    return {
      client: this.client, configuredClient: last?.url === endpoint(this.settings) ? clientChoice.safeParse(last.client).data : undefined,
      settings: this.settings, interfaces: this.network.interfaces(), cloud: this.profile.type === "cloud",
      configured: this.owner.configured, native: this.owner.native, available: nativeAvailable(),
      certificate: this.certificates.info(), history: this.history.entries(), active,
      networkChanged: this.networkChanged || !this.network.matches(this.settings.lan),
    };
  }

  async tls() {
    if (this.updating || !this.owner.configured || !this.valid()) throw Error("mcp.unavailable");
    if (this.networkChanged || !this.network.matches(this.settings.lan)) throw Error("mcp.network");
    const { lan, lanHttps, localHttps } = this.settings;
    if (lan ? lanHttps : localHttps) return this.certificates.load(lan?.ip ?? "localhost");
  }

  async update(window: BrowserWindow, input: unknown, active?: string) {
    const parsed = settingAction.safeParse(input);
    if (!parsed.success) throw Error("mcp.invalid");
    const action = parsed.data;
    if (action.type === "client") {
      if (active) throw Error("mcp.busy");
      this.store.save("client.json", action.client);
      this.client = action.client;
      return;
    }
    if (action.type === "revoke") {
      if (!active || active !== action.session) throw Error("mcp.expired");
      this.revoke();
      return;
    }
    if (this.updating) throw Error("mcp.busy");
    this.updating = true;
    try {
      switch (action.type) {
        case "clear": this.history.clear(); return;
        case "configure": {
          const s = action.settings;
          if (active && action.confirmed !== active) throw Error("mcp.confirmStop");
          if (!this.network.matches(s.lan)) throw Error("mcp.network");
          if (s.lan && !s.lanHttps && !action.insecure) throw Error("mcp.warning");
          this.store.save("settings.json", s);
          this.settings = s;
          this.networkChanged = false;
          this.revoke();
          return;
        }
        case "password": {
          const recovery = await this.owner.change(action.previous, action.next, action.recover);
          this.revoke();
          return recovery;
        }
        case "native":
          if (!this.valid()) throw Error("mcp.expired");
          await this.owner.setNative(action.password, action.enabled);
          return;
        case "certificate": {
          const host = this.settings.lan?.ip ?? "localhost";
          if (action.action === "export") {
            const choice = await dialog.showSaveDialog(window, { defaultPath: "hightex-mcp.crt" });
            if (choice.filePath && !choice.canceled) await writeFile(choice.filePath, this.certificates.publicPem());
            return;
          }
          if (active) throw Error("mcp.confirmStop");
          if (action.action === "generate") return await this.certificates.generate(host);
          const select = async (extensions: string[]) => {
            const choice = await dialog.showOpenDialog(window, { properties: ["openFile"],
              filters: [{ name: extensions.join(", "), extensions }] });
            if (choice.canceled) return;
            const file = choice.filePaths[0];
            const info = await stat(file);
            if (!info.isFile() || info.size > 131072) throw Error("mcp.badCertificate");
            return readFile(file, "utf8");
          };
          const certificate = await select(["crt", "cert", "pem"]);
          if (!certificate) return;
          const key = await select(["key", "pem"]);
          if (key) this.certificates.import(certificate, key, host);
        }
      }
    } finally { this.updating = false; }
  }
}
