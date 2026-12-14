import { workspaceErrorMessage } from "@/workspaces/error-message";
import { useIPC } from "@/hooks/use-ipc";
import { useConfig } from "@/hooks/use-config";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useState } from "react";
import {
  ArrowRightLeft,
  Check,
  Cloud,
  Laptop,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { useAuthModal } from "@/context/auth-modal-context";
import { useOnline } from "@/hooks/use-online";
import { LANGUAGE_OPTIONS, t, type SupportedLanguage } from "@/utils/lang";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ListFilter } from "./dashboard/list-filter";
import { WorkspaceAccount } from "./workspace-account";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

export function WorkspaceProfiles() {
  const { saveConfig } = useConfig();
  const { state, setState, error, setError } = useWorkspaces();
  const language = useAppLanguage();
  const online = useOnline();
  const { openLogin, closeLogin } = useAuthModal();
  const [name, setName] = useState("");
  const [type, setType] = useState<"local" | "cloud">("local");
  const [createOpen, setCreateOpen] = useState(false);
  const [renameId, setRenameId] = useState<string>();
  const [renameName, setRenameName] = useState("");
  const [deleteId, setDeleteId] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (!state?.migrationComplete) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(workspaceErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const createWorkspace = () =>
    run(async () => {
      const previousIds = new Set(state.profiles.map((profile) => profile.id));
      const next = await useIPC("workspaces").workspaces.create({ name, type });
      const created = next.profiles.find(
        (profile) => !previousIds.has(profile.id),
      );
      setState(next);
      window.dispatchEvent(new Event("workspaces:changed"));
      setName("");
      setType("local");
      setCreateOpen(false);
      if (type === "cloud" && created)
        await useIPC("workspaces").workspaces.switch(created.id);
    });

  const renameWorkspace = () =>
    run(async () => {
      if (!renameId) return;
      setState(
        await useIPC("workspaces").workspaces.rename(renameId, renameName),
      );
      window.dispatchEvent(new Event("workspaces:changed"));
      setRenameId(undefined);
    });

  const deleteWorkspace = () =>
    run(async () => {
      if (!deleteId) return;
      setState(await useIPC("workspaces").workspaces.delete(deleteId));
      window.dispatchEvent(new Event("workspaces:changed"));
      setDeleteId(undefined);
    });

  const connectWorkspace = (profile: WorkspaceProfile) =>
    run(async () => {
      if (profile.id !== state.activeId) {
        if (profile.type === "local" && !profile.pendingCloudBinding) {
          const next = await useIPC("workspaces").workspaces.beginCloudBinding(
            profile.id,
          );
          setState(next);
          window.dispatchEvent(new Event("workspaces:changed"));
        }
        await useIPC("workspaces").workspaces.switch(profile.id);
        return;
      }
      if (profile.type === "local" && !profile.pendingCloudBinding) {
        setState(
          await useIPC("workspaces").workspaces.beginCloudBinding(profile.id),
        );
        window.dispatchEvent(new Event("workspaces:changed"));
      }
      openLogin();
    });

  const cancelConnection = (profile: WorkspaceProfile) =>
    run(async () => {
      if (profile.id === state.activeId)
        await useIPC("session").session.browser.cancel();
      setState(
        await useIPC("workspaces").workspaces.cancelCloudBinding(profile.id),
      );
      window.dispatchEvent(new Event("workspaces:changed"));
      if (profile.id === state.activeId) closeLogin();
    });

  return (
    <>
      <section className="min-w-0" data-workspace-profiles>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-base font-semibold tracking-tight">
              {t("workspace_profiles.profiles_title")}
            </h2>
            <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-muted-foreground">
              {t("workspace_profiles.profiles_description")}
            </p>
          </div>
          <Button
            data-tour="workspace-create"
            className="workspace-primary"
            disabled={busy}
            onClick={() => setCreateOpen(true)}
          >
            <Plus />
            {t("workspace_profiles.create")}
          </Button>
        </header>
        <div className="workspace-list-box mt-4 space-y-1" data-profile-list>
          {state.profiles.map((profile) => {
            const active = profile.id === state.activeId;
            const Icon =
              profile.type === "cloud" || profile.pendingCloudBinding
                ? Cloud
                : Laptop;
            return (
              <div
                key={profile.id}
                className={`workspace-list-row group flex flex-wrap items-center gap-3 rounded-lg p-3 transition-colors ${
                  active
                    ? "bg-background"
                    : "hover:bg-accent"
                }`}
                data-workspace-profile={profile.id}
                data-selected={active}
              >
                <span className="workspace-tile flex size-10 shrink-0 items-center justify-center rounded-lg">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1 basis-44">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium">
                      {profile.name}
                    </p>
                    {active && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--workspace-brand)] px-2 py-0.5 text-[11px] font-medium text-[var(--workspace-brand-ink)]">
                        <Check className="size-3" />
                        {t("workspace_profiles.active_badge")}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {profile.pendingCloudBinding
                      ? t("workspace_profiles.cloud_pending")
                      : profile.type === "cloud"
                        ? profile.accountId
                          ? t("workspace_profiles.cloud_bound")
                          : t("workspace_profiles.cloud_unbound")
                        : t("workspace_profiles.local")}
                  </p>
                  <WorkspaceAccount profile={profile} />
                  {active && profile.id !== "local" && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("workspace_profiles.delete_active_hint")}
                    </p>
                  )}
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      setRenameId(profile.id);
                      setRenameName(profile.name);
                    }}
                  >
                    <Pencil />
                    <span className="sr-only">
                      {t("workspace_profiles.rename")}
                    </span>
                  </Button>
                  {!active && profile.id !== "local" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={busy}
                      onClick={() => setDeleteId(profile.id)}
                    >
                      <Trash2 />
                      <span className="sr-only">
                        {t("workspace_profiles.delete")}
                      </span>
                    </Button>
                  )}
                  {!active && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          useIPC("workspaces").workspaces.switch(profile.id),
                        )
                      }
                    >
                      <ArrowRightLeft />
                      {t("workspace_profiles.switch")}
                    </Button>
                  )}
                  {active &&
                    profile.type === "local" &&
                    !profile.legacyCloudBinding &&
                    (profile.pendingCloudBinding ? (
                      <>
                        <Button
                          size="sm"
                          disabled={busy || (active && !online)}
                          onClick={() => void connectWorkspace(profile)}
                        >
                          <Cloud />
                          {t("workspace_profiles.continue_login")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void cancelConnection(profile)}
                        >
                          {t("workspace_profiles.cancel_cloud")}
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy || (active && !online)}
                        onClick={() => void connectWorkspace(profile)}
                      >
                        <Cloud />
                        {t("workspace_profiles.connect_cloud")}
                      </Button>
                    ))}
                  {active && profile.type === "cloud" && !profile.accountId && (
                    <Button
                      size="sm"
                      disabled={busy || !online}
                      onClick={() => void connectWorkspace(profile)}
                    >
                      <Cloud />
                      {t("workspace_profiles.continue_login")}
                    </Button>
                  )}
                  {!active &&
                    profile.type === "local" &&
                    profile.pendingCloudBinding && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void cancelConnection(profile)}
                      >
                        {t("workspace_profiles.cancel_cloud")}
                      </Button>
                    )}
                </div>
              </div>
            );
          })}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="pt-2 text-xs leading-relaxed text-muted-foreground">
            {t("workspace_profiles.switch_hint")}
          </p>
        </div>
      </section>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="workspace sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("workspace_profiles.create_title")}</DialogTitle>
            <DialogDescription>
              {t("workspace_profiles.create_description")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void createWorkspace();
            }}
          >
            <label className="block space-y-1.5 text-sm">
              <span>{t("workspace_profiles.name")}</span>
              <Input
                value={name}
                maxLength={100}
                required
                disabled={busy}
                autoFocus
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <div className="space-y-1.5 text-sm">
              <label htmlFor="workspace-type">{t("workspace_profiles.type")}</label>
              <ListFilter<"local" | "cloud">
                id="workspace-type"
                label={t("workspace_profiles.type")}
                value={type}
                disabled={busy}
                onChange={setType}
                options={[
                  { value: "local", label: t("workspace_profiles.local_type") },
                  { value: "cloud", label: t("workspace_profiles.cloud_type") },
                ]}
              />
            </div>
            {state.profiles.length === 1 && (
              <div className="space-y-1.5 text-sm">
                <label htmlFor="workspace-language">{t("workspace_profiles.language")}</label>
                <ListFilter<SupportedLanguage>
                  id="workspace-language"
                  label={t("workspace_profiles.language")}
                  value={language}
                  disabled={busy}
                  onChange={(language) => void saveConfig({ language })}
                  options={LANGUAGE_OPTIONS}
                />
              </div>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              {type === "cloud"
                ? t("workspace_profiles.cloud_hint")
                : t("workspace_profiles.local_hint")}
            </p>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setCreateOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={busy || !name.trim()}>
                {busy ? t("common.loading") : t("workspace_profiles.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(renameId)}
        onOpenChange={(open) => !open && setRenameId(undefined)}
      >
        <DialogContent className="workspace sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("workspace_profiles.rename_title")}</DialogTitle>
            <DialogDescription>
              {t("workspace_profiles.rename_description")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void renameWorkspace();
            }}
          >
            <Input
              value={renameName}
              maxLength={100}
              required
              disabled={busy}
              autoFocus
              onChange={(event) => setRenameName(event.target.value)}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setRenameId(undefined)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={busy || !renameName.trim()}>
                {t("workspace_profiles.rename_action")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => !open && setDeleteId(undefined)}
      >
        <DialogContent className="workspace sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("workspace_profiles.delete_title")}</DialogTitle>
            <DialogDescription>
              {t("workspace_profiles.delete_description", {
                name: state.profiles.find((profile) => profile.id === deleteId)
                  ?.name,
              })}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setDeleteId(undefined)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy || !deleteId}
              onClick={() => void deleteWorkspace()}
            >
              <Trash2 />
              {busy
                ? t("common.loading")
                : t("workspace_profiles.delete_action")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
