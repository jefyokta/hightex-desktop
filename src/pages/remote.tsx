import { useAppLanguage } from "@/hooks/use-app-language";
import { useUser } from "@/hooks/use-user";
import { useOnline } from "@/hooks/use-online";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { useCloudDraft, useRemoteDocuments } from "@/hooks/use-remote-documents";
import { LoginGate } from "@/components/login-gate";
import { Link } from "react-router-dom";
import { Page, PageNotice } from "@/components/dashboard/page";
import { Disclosure } from "@/components/ui/disclosure";
import { Button } from "@/components/ui/button";
import { CloudVersionCard } from "@/components/cloud/cloud-version-card";
import { CloudUploadForm } from "@/components/cloud/cloud-upload-form";
import {
  CloudVersionHistory,
  useCloudHistoryPanel,
} from "@/components/cloud/cloud-version-history";
import {
  AlertCircle,
  FolderOpen,
  History,
  LoaderCircle,
  RefreshCw,
  X,
} from "lucide-react";
import { t } from "@/utils/lang";

export const RemoteDocuments = () => {
  useAppLanguage();
  const { user } = useUser();
  const online = useOnline();
  const { state } = useWorkspaces();
  const local =
    !state ||
    state.profiles.find((profile) => profile.id === state.activeId)?.type ===
      "local";
  if (local || !user) return <LoginGate />;
  return (
    <RemoteWorkspace key={`${state.activeId}:${user.id}`} online={online} />
  );
};

function RemoteWorkspace({ online }: { online: boolean }) {
  const draft = useCloudDraft();
  return <RemoteDocumentsContent key={String(online)} online={online} draft={draft} />;
}

function RemoteDocumentsContent({ online, draft }: {
  online: boolean;
  draft: ReturnType<typeof useCloudDraft>;
}) {
  const cloud = useRemoteDocuments(online, draft);
  const history = useCloudHistoryPanel();
  const {
    current,
    archives,
    task,
    busy,
    loaded,
    notice,
    dismissNotice,
    refresh,
  } = cloud;
  const pullingSha = task?.kind === "pull" ? (task.sha ?? "latest") : null;

  return (
    <main className="min-w-0">
      <Page
        tone="ink"
        className="cloud-page min-w-0"
        title={t("remote.title")}
        description={t("remote.subtitle")}
        actions={
          online && <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              ref={history.trigger}
              aria-expanded={history.open}
              aria-haspopup={history.wide ? undefined : "dialog"}
              onClick={() => history.setOpen(!history.open)}
            >
              <History className="size-4" />
              {t("remote.history")}
              {archives.length > 0 && (
                <span className="rounded-full bg-[var(--input)] px-1.5 text-[11px] leading-5">
                  {archives.length}
                </span>
              )}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refresh()}
              disabled={!online || busy}
            >
              {task?.kind === "refresh" ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {t("remote.refresh")}
            </Button>
          </div>
        }
      >
        {!online && (
          <PageNotice tone="warning" action={
            <Button asChild variant="secondary" size="sm">
              <Link to="/dashboard/projects/local"><FolderOpen />{t("workspace.back_documents")}</Link>
            </Button>
          }>
            {t("remote.offline_description")}
          </PageNotice>
        )}

        {notice && (
          <div
            role="alert"
            className="workspace-notice"
            data-tone="warning"
          >
            <AlertCircle data-notice-icon className="size-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-3">
              <p className="wrap-break-word">{notice.message}</p>
              {notice.action && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={notice.action.run}
                  disabled={busy || !online}
                >
                  {notice.action.label}
                </Button>
              )}
            </div>
            <button
              type="button"
              aria-label={t("remote.close_notice")}
              onClick={dismissNotice}
              className="-m-1 rounded-full p-1.5 opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {online && <div className="cloud-columns grid min-w-0 items-start gap-6">
          <div className="min-w-0 space-y-4">
            <CloudUploadForm
              documents={cloud.documents}
              details={cloud.labels.details}
              online={online}
              selectedId={cloud.selectedId}
              selectedDocument={cloud.selectedDocument}
              current={current}
              isLinked={cloud.isLinked}
              isIntern={cloud.isIntern}
              cloudAhead={cloud.cloudAhead}
              loaded={loaded}
              busy={busy}
              task={task}
              editorOpen={cloud.editorOpen}
              pushHint={cloud.pushHint}
              commitMessage={cloud.commitMessage}
              onSelectDocument={cloud.setSelectedId}
              onCommitMessageChange={cloud.setCommitMessage}
              onPush={(force) => void cloud.push(force)}
            />
            <Disclosure
              className="px-1"
              label={t("remote.guide")}
              triggerClassName="text-muted-foreground hover:text-foreground"
            >
              <div className="grid gap-3 py-3">
                {[
                  [t("remote.guide_select"), t("remote.guide_select_description")],
                  [t("remote.guide_save"), t("remote.guide_save_description")],
                  [t("remote.guide_review"), t("remote.guide_review_description")],
                ].map(([title, description]) => (
                  <div key={title}>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {description}
                    </p>
                  </div>
                ))}
              </div>
            </Disclosure>
          </div>
          <div className="min-w-0 space-y-4">
            <CloudVersionCard
              current={current}
              linkedDocument={cloud.linkedDocument && {
                id: cloud.linkedDocument.id,
                title: cloud.labels.label(cloud.linkedDocument),
              }}
              selectedBinding={cloud.selectedBinding}
              online={online}
              loaded={loaded}
              busy={busy}
              showSkeleton={!loaded && online && task?.kind === "refresh"}
              pullingSha={pullingSha}
              onDownload={(target) => void cloud.download(target)}
            />
            <CloudVersionHistory
              trigger={history.trigger}
              wide={history.wide}
              archives={archives}
              online={online}
              busy={busy}
              pullingSha={pullingSha}
              loaded={loaded}
              restoreTarget={cloud.selectedDocument && cloud.labels.label(cloud.selectedDocument)}
              open={history.open}
              onOpenChange={history.setOpen}
              onDownload={(sha256) =>
                void cloud.download({ kind: "history", sha256 })
              }
              onRestore={(sha256) => void cloud.download({ kind: "restore", sha256 })}
            />
          </div>
        </div>}
      </Page>
    </main>
  );
}
