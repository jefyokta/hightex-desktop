import { t, type LocaleKey } from "@/utils/lang";

const messages = new Map<string, LocaleKey>([
  ["Workspace name already exists", "workspace_profiles.name_taken"],
  ["Workspace switch canceled; an editor remains open.", "workspace_profiles.switch_canceled"],
  ["Close preview or export windows before switching workspaces.", "workspace_profiles.switch_blocked"],
  ["Close other windows before deleting a workspace", "workspace_profiles.delete_blocked"],
  ["Workspace switch canceled because a file or link was opened.", "workspace_profiles.switch_interrupted"],
]);

export function workspaceErrorMessage(cause: unknown) {
  const message = cause instanceof Error ? cause.message : String(cause);
  // Electron prefixes rejected invoke calls with the IPC channel name.
  const key = messages.get(message.replace(/^Error invoking remote method 'workspaces:[^']+': Error: /, ""));
  return key ? t(key) : message;
}
