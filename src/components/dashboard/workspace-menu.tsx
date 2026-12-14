import { useState } from "react";
import {
  ChevronRight,
  ChevronsUpDown,
  Cloud,
  Laptop,
  LoaderCircle,
  LogIn,
  LogOut,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthModal } from "@/context/auth-modal-context";
import { useLogoutModal } from "@/context/logout-modal-context";
import { useIPC } from "@/hooks/use-ipc";
import { useOnline } from "@/hooks/use-online";
import { useUser } from "@/hooks/use-user";
import { t } from "@/utils/lang";
import { workspaceErrorMessage } from "@/workspaces/error-message";
import { truncate } from "@/utils/truncate";

type Props = {
  state: WorkspaceState;
  active?: WorkspaceProfile;
  onNavigate(path: string): void;
};

function WorkspaceType({ profile, compact = false }: { profile: WorkspaceProfile; compact?: boolean }) {
  const cloud = profile.type === "cloud" || profile.pendingCloudBinding;
  const Icon = cloud ? Cloud : Laptop;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className={compact ? "sr-only" : undefined}>
        {t(cloud ? "workspace_profiles.cloud_type" : "workspace_profiles.local_type")}
      </span>
    </span>
  );
}

export function WorkspaceMenu({ state, active, onNavigate }: Props) {
  const { user } = useUser();
  const { openLogin } = useAuthModal();
  const { openLogout } = useLogoutModal();
  const online = useOnline();
  const [switching, setSwitching] = useState<string>();
  const [open, setOpen] = useState(false);
  const manage = () => onNavigate("/workspaces");

  if (!active || !state.migrationComplete)
    return (
      <button type="button" data-tour="workspace-manage" className="workspace-nav-item" onClick={manage}>
        <span className="workspace-nav-icon" aria-hidden="true">
          <Settings2 size={17} />
        </span>
        <span className="truncate">{t("workspace_profiles.manage")}</span>
      </button>
    );

  const cloud = active.type === "cloud" || active.pendingCloudBinding;
  const account = user ? user.name : active.accountEmail;
  const identity = user && user.identity_number;
  const accountLabel = account !== active.name ? account : undefined;
  const others = state.profiles.filter(profile => profile.id !== active.id);

  const switchTo = async (profile: WorkspaceProfile) => {
    if (switching) return;
    setSwitching(profile.name);
    try {
      await useIPC("workspaces").workspaces.switch(profile.id);
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause));
    } finally {
      setSwitching(undefined);
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-workspace-menu=""
          disabled={!!switching}
          aria-label={`${t("workspace_profiles.active")}, ${active.name}`}
          title={active.name}
          className="workspace-account flex w-full items-center gap-2.5 rounded-lg p-2.5 text-left"
        >
          <Avatar name={active.name} size="md" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-foreground">{active.name}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              {switching ? (
                <span role="status" className="truncate">
                  {t("workspace_profiles.switching", { name: switching })}
                </span>
              ) : (
                <>
                  <WorkspaceType profile={active} compact={!!user && !!accountLabel} />
                  {user && accountLabel && <span className="truncate">{accountLabel}</span>}
                </>
              )}
            </span>
          </span>
          {switching
            ? <LoaderCircle className="size-4 shrink-0 animate-spin" />
            : <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={10}
        collisionPadding={12}
        className="workspace-profile-menu w-84 max-w-[calc(100vw-24px)] p-2"
      >
        <DropdownMenuItem
          className="workspace-identity flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5"
          textValue={t("profile.title")}
          aria-label={t("profile.title") + ", " + active.name}
          onSelect={() => onNavigate("/profile")}
        >
          <Avatar name={active.name} size="md" />
          <span className="min-w-0 flex-1 ">
            {/* <span className="flex flex-wrap items-center justify-between gap-x-2 text-[11px] font-medium text-muted-foreground">
              <WorkspaceType profile={active} compact/>
            </span> */}
            <span className="mt-0.5 block text-sm font-semibold text-foreground wrap-anywhere">
              {truncate(
                active.name
                , 20)}               <WorkspaceType profile={active} compact />

            </span>
            {(accountLabel || identity) && (
              <span className="mt-1 block text-xs font-normal text-muted-foreground wrap-anywhere">
                {accountLabel}
                {identity && (accountLabel ? ` (${identity})` : identity)}
              </span>
            )}
          </span>
          <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
        </DropdownMenuItem>

        {others.length > 0 && (
          <>
            <DropdownMenuLabel className="mt-3 px-3 pb-1 text-xs font-semibold text-foreground">
              {t("workspace_profiles.other")}
            </DropdownMenuLabel>

            <div className="space-y-0.5 p-0.5">
              {others.map(profile => (
                <DropdownMenuItem
                  key={profile.id}
                  title={profile.name}
                  textValue={profile.name}
                  className="gap-3 rounded-md px-2.5 py-1.5"
                  onSelect={() => void switchTo(profile)}
                >
                  <Avatar name={profile.name} className="bg-(--workspace-contrast)! text-(--workspace-contrast-ink)!" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{profile.name}</span>
                    {profile.accountEmail && (
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground" title={profile.accountEmail}>
                        {profile.accountEmail}
                      </span>
                    )}
                  </span>
                  <WorkspaceType profile={profile} compact />
                </DropdownMenuItem>
              ))}
            </div>
          </>
        )}
        <DropdownMenuItem
          className="mt-1 gap-3 rounded-md px-3 py-2 text-[13px]"
          onSelect={manage}
        >
          <Settings2 />
          {t("workspace_profiles.manage")}
        </DropdownMenuItem>
        {user ? (
          <DropdownMenuItem
            className="gap-3 text-(--workspace-danger) hover:text-(--workspace-danger)! rounded-md px-3 py-2 text-[13px]"
            onSelect={openLogout}
          >
            <LogOut className="text-(--workspace-danger) hover:text-(--workspace-danger)!" />
            {t("common.logout")}
          </DropdownMenuItem>
        ) : cloud ? (
          <DropdownMenuItem
            className="gap-3 rounded-md px-3 py-2 text-[13px]"
            disabled={!online}
            title={!online ? t("workspace.offline_login") : undefined}
            onSelect={openLogin}
          >
            <LogIn />
            {t(active.pendingCloudBinding ? "workspace_profiles.continue_login" : "common.login")}
            {!online && <span className="ml-auto text-xs text-muted-foreground">{t("splash.offline")}</span>}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
