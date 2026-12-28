import { ArrowRight, LoaderCircle, UploadCloud } from "lucide-react";
import { Link } from "react-router-dom";
import { PageNotice } from "@/components/dashboard/page";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { CloudDocumentPicker } from "./cloud-document-picker";
import { Textarea } from "@/components/ui/textarea";
import type { CloudCommit } from "@/cloud/documents";
import type { RemoteDocumentTask } from "@/hooks/use-remote-documents";
import { t } from "@/utils/lang";

interface Props {
  online: boolean;
  documents: HighTexDocument[];
  details: ReadonlyMap<string, string>;
  selectedId: string;
  selectedDocument?: HighTexDocument;
  current?: CloudCommit;
  isLinked: boolean;
  isIntern: boolean;
  cloudAhead: boolean;
  loaded: boolean;
  busy: boolean;
  task: RemoteDocumentTask | null;
  editorOpen: boolean;
  pushHint: string;
  commitMessage: string;
  onSelectDocument(id: string): void;
  onCommitMessageChange(message: string): void;
  onPush(force: boolean): void;
}

export function CloudUploadForm({
  online,
  documents,
  details,
  selectedId,
  selectedDocument,
  current,
  isLinked,
  isIntern,
  cloudAhead,
  loaded,
  busy,
  task,
  editorOpen,
  pushHint,
  commitMessage,
  onSelectDocument,
  onCommitMessageChange,
  onPush,
}: Props) {
  const replacing = !!current && !isLinked;
  const warning = cloudAhead || replacing;
  return (
    <section data-tour="cloud-upload-form" className="workspace-compose min-w-0 rounded-xl bg-(--workspace-soft) p-4 sm:p-5">
      <header>
        <h2 className="text-base font-semibold tracking-tight">{t("remote.save_to_cloud")}</h2>
      </header>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <label htmlFor="cloud-doc-select" className="text-sm font-medium">
            {t("remote.document_label")}
          </label>
          <CloudDocumentPicker
            id="cloud-doc-select"
            documents={documents}
            details={details}
            selected={selectedDocument}
            onChange={onSelectDocument}
            disabled={busy}
            placeholder={
              !online
                ? t("splash.offline")
                : !loaded
                  ? t(task ? "common.loading" : "remote.cloud_status_unavailable")
                  : documents.length
                    ? t("remote.choose_document")
                    : t("remote.no_local_document")
            }
          />

          {selectedDocument && loaded && !editorOpen && !isIntern && (
            <PageNotice tone={warning ? "warning" : "success"}>
              <span className="font-medium">
                {t(cloudAhead ? "remote.cloud_changed" : replacing ? "remote.replaces_cloud_slot"
                  : isLinked ? "remote.linked_cloud" : "remote.ready_first_backup")}
              </span>
              {warning && <p className="mt-1 leading-relaxed">
                {t(cloudAhead ? "remote.cloud_ahead_hint" : "remote.save_review_hint")}
              </p>}
            </PageNotice>
          )}
          {loaded && !documents.length && (
            <Link to="/dashboard/projects/local" className="workspace-link inline-flex gap-1 text-sm hover:underline">
              {t("workspace.back_documents")}<ArrowRight className="size-4"/>
            </Link>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="cloud-commit-message"
            className="flex items-baseline justify-between text-sm font-medium"
          >
            <span>
              {t("remote.note")}{" "}
              <span className="font-normal text-muted-foreground">
                ({t("remote.optional")})
              </span>
            </span>
            {commitMessage && <span className="text-xs font-normal tabular-nums text-muted-foreground">
              {commitMessage.length}/255
            </span>}
          </label>
          <Textarea
            id="cloud-commit-message"
            value={commitMessage}
            onChange={(event) => onCommitMessageChange(event.target.value)}
            maxLength={255}
            rows={2}
            placeholder={t("remote.commit_placeholder")}
            disabled={busy || !selectedDocument}
            className="min-h-16 resize-y bg-card"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            id="cloud-push-readiness"
            role="status"
            className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground empty:hidden"
          >
            {pushHint}
          </p>
          <Button
            onClick={() => onPush(false)}
            disabled={Boolean(pushHint)}
            className="workspace-primary ml-auto w-full sm:w-auto"
            aria-describedby="cloud-push-readiness"
            title={pushHint || t("remote.save_local_to_cloud")}
          >
            {task?.kind === "push" ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <UploadCloud className="size-4" />
            )}
            {task?.kind === "push"
              ? t("remote.saving")
              : t("remote.save_version")}
          </Button>
        </div>
        {current && selectedDocument && !isIntern && (
          <Disclosure
            data-cloud-force-push
            className="pt-1"
            triggerClassName="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground"
            label={t("remote.force_push")}
          >
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {t("remote.force_push_description")}
            </p>
            <Button
              variant="destructive"
              size="sm"
              className="mt-3"
              disabled={Boolean(pushHint)}
              aria-describedby="cloud-push-readiness"
              onClick={() => onPush(true)}
            >
              {task?.kind === "push" && task.force ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <UploadCloud className="size-4" />
              )}
              {t("remote.force_push_local")}
            </Button>
          </Disclosure>
        )}
        <Link className="workspace-link flex items-center justify-between gap-2 border-t pt-4 text-sm font-medium hover:underline"
          to="/dashboard/submissions" state={{ localDocumentId: selectedId }}>
          {t("remote.open_review_request")}<ArrowRight className="size-4"/>
        </Link>
      </div>
    </section>
  );
}
