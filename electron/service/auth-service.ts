import { dialog, shell } from "electron";
import { AuthClient } from "../clients/auth-client";
import { accountRequest } from "../transports/account-transport";
import { SessionService } from "./session-service";
import { ServerUrl } from "../url/server-url";
import { SessionHandler } from "../handlers/session-handlers";
import { WorkspaceRuntime } from "../workspaces/runtime";
import { WorkspaceRegistry } from "../workspaces/registry";
import { ProfileService } from "./profile-service";
import { ConfigService } from "./config-service";
import { EditorWindow } from "../windows/editor-window";
import { restartApplication } from "../utilities/restart-application";
import en from "../../src/locales/en.json";
import id from "../../src/locales/id.json";

async function activateWorkspace(
  registry: WorkspaceRegistry,
  id: string,
  user: User,
  token: string,
  expiresAt: string,
) {
  if (!(await EditorWindow.prepareForWorkspaceSwitch()))
    throw Error("workspace_canceled");
  SessionService.saveForWorkspace(
    registry.directory(id),
    user,
    token,
    expiresAt,
  );
  registry.write({ ...registry.read(), activeId: id });
  WorkspaceRuntime.switching = true;
  setTimeout(() => {
    void restartApplication().catch(() => {
      WorkspaceRuntime.switching = false;
    });
  }, 200);
}

export const desktopAuth = new AuthClient({
  serverUrl: () => {
    if (
      WorkspaceRuntime.profile &&
      !WorkspaceRuntime.migrating &&
      WorkspaceRuntime.profile.type === "local" &&
      !WorkspaceRuntime.profile.pendingCloudBinding
    )
      throw Error("Create or switch to a cloud profile to sign in.");
    return ServerUrl.instance.api.href;
  },
  request: accountRequest,
  session: () => ({
    token: SessionService.getToken(),
    user: SessionService.getUser(),
  }),
  save: async (user, token, expiresAt) => {
    if (
      WorkspaceRuntime.root &&
      !WorkspaceRuntime.migrating &&
      WorkspaceRuntime.profile
    ) {
      if (!WorkspaceRuntime.serverUrl)
        throw Error("Workspace server is not initialized");
      const registry = new WorkspaceRegistry(
        WorkspaceRuntime.root,
        WorkspaceRuntime.serverUrl,
      );
      const active = WorkspaceRuntime.profile;
      const accountId = String(user.id);
      const existing = registry.findByAccount(accountId);

      if (existing && existing.id !== active.id) {
        await activateWorkspace(
          registry,
          existing.id,
          user,
          token,
          expiresAt,
        );
        return;
      }

      if (active.type === "local" && !active.pendingCloudBinding)
        throw Error("Create or switch to a cloud profile to sign in.");

      const bindable =
        (active.type === "local" && active.pendingCloudBinding) ||
        (active.type === "cloud" &&
          (!active.accountId || active.accountId === accountId));

      if (!bindable) {
        const locale =
          ConfigService.getKey("language") === "id" ? id : en;
        const choice = await dialog.showMessageBox({
          type: "question",
          title: "HighTex",
          message: locale.desktop_auth.create_workspace_title,
          detail: locale.desktop_auth.create_workspace_detail.replace(
            "{{email}}",
            user.email,
          ),
          buttons: [
            locale.desktop_auth.create_workspace_confirm,
            locale.desktop_auth.create_workspace_cancel,
          ],
          defaultId: 0,
          cancelId: 1,
        });
        if (choice.response !== 0) throw Error("workspace_canceled");
        const { profile } = registry.createCloudForAccount(
          accountId,
          user.email,
          user.name || user.email,
        );
        await activateWorkspace(registry, profile.id, user, token, expiresAt);
        return;
      }

      const firstBinding =
        !active.accountId || active.serverUrl !== WorkspaceRuntime.serverUrl;
      WorkspaceRuntime.profile = registry.bindAccount(accountId, user.email);
      if (WorkspaceRuntime.profile.type === "cloud" && firstBinding)
        ProfileService.clearProfilePicture();
    }
    SessionService.setToken(token);
    SessionService.setExpiry(expiresAt);
    SessionService.setUser(user);
  },
  clear: () => SessionService.clear(),
  pending: () => SessionService.pendingBrowser(),
  setPending: (value) => SessionService.setPendingBrowser(value),
  broadcast: () => SessionHandler.broadcastSession(),
  open: (url) => shell.openExternal(url),
});
