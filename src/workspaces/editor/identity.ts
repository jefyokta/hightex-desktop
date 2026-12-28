import { useIPC } from "@/hooks/use-ipc";
import type { WorkspaceAuthorProfile } from "@/utils/author-profile";

export function onAuthorChange(changed: () => void) {
  const offProfile = useIPC("profile").profile?.onChange?.(changed);
  const offSession = useIPC("session").session?.onChange?.(changed);
  return () => {
    offProfile?.();
    offSession?.();
  };
}

export function onWorkspaceChange(changed: () => void) {
  const offSession = useIPC("session").session?.onChange?.(changed);
  const offWorkspace = useIPC("workspaces").workspaces?.onChange?.(changed);
  return () => {
    offSession?.();
    offWorkspace?.();
  };
}

export const authorProfile = {
  read: () => useIPC("profile").profile.get(),
  update: (patch: Partial<Profile>) => useIPC("profile").profile.set(patch),
};

// Bind profile reads and their invalidation listeners to the same window.
let workspaceAuthorProfile: Promise<WorkspaceAuthorProfile> | undefined;
let subscribedWindow: Window | undefined;
let unsubscribeProfile: (() => void) | undefined;
let unsubscribeSession: (() => void) | undefined;
let unsubscribeFrame: (() => void) | undefined;

export const invalidateWorkspaceAuthorProfile = () => {
  workspaceAuthorProfile = undefined;
};

const getProfileWindow = (): Window => {
  const host = useIPC("profile");
  if (host.profile) return host;
  throw Error("Workspace profile API is not available.");
};

const unsubscribeWorkspaceProfile = () => {
  unsubscribeProfile?.();
  unsubscribeSession?.();
  unsubscribeFrame?.();
  unsubscribeProfile = undefined;
  unsubscribeSession = undefined;
  unsubscribeFrame = undefined;
  subscribedWindow = undefined;
  invalidateWorkspaceAuthorProfile();
};

export const getWorkspaceAuthorProfile =
  async (): Promise<WorkspaceAuthorProfile> => {
    const profileWindow = getProfileWindow();
    if (subscribedWindow !== profileWindow) {
      unsubscribeWorkspaceProfile();
      subscribedWindow = profileWindow;
      unsubscribeProfile = profileWindow.profile.onChange?.(
        invalidateWorkspaceAuthorProfile,
      );
      unsubscribeSession = profileWindow.session?.onChange?.(
        invalidateWorkspaceAuthorProfile,
      );
      if (profileWindow !== window) {
        const frame = window;
        frame.addEventListener("pagehide", unsubscribeWorkspaceProfile, {
          once: true,
        });
        unsubscribeFrame = () =>
          frame.removeEventListener("pagehide", unsubscribeWorkspaceProfile);
      }
    }
    if (workspaceAuthorProfile) return workspaceAuthorProfile;
    const pending = (async () => {
      const profile = await profileWindow.profile.get();
      const bytes = await profileWindow.profile.picture();
      return {
        name: profile.name,
        nim: profile.nim,
        advisorName: profile.advisorName,
        advisorNip: profile.advisorNip,
        secondAdvisor: profile.secondAdvisor,
        committee: profile.committee ?? {},
        cv: profile.cv,
        picture: bytes
          ? new Blob([new Uint8Array(bytes)], { type: "image/webp" })
          : undefined,
        isCloud: profile.isCloud,
      } satisfies WorkspaceAuthorProfile;
    })();
    workspaceAuthorProfile = pending;
    void pending.catch(() => {
      if (workspaceAuthorProfile === pending)
        invalidateWorkspaceAuthorProfile();
    });
    return pending;
  };
