import { LoaderCircle, UploadCloud } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CloudCommit } from "@/cloud/documents";
import type { RemoteDocumentTask } from "@/hooks/use-remote-documents";
import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";

interface Props {
  documents: HighTexDocument[];
  selectedId: string;
  selectedDocument?: HighTexDocument;
  current?: CloudCommit;
  isLinked: boolean;
  isIntern: boolean;
  cloudAhead: boolean;
  loaded: boolean;
  busy: boolean;
  task: RemoteDocumentTask | null;
  pushHint: string;
  commitMessage: string;
  onSelectDocument(id: string): void;
  onCommitMessageChange(message: string): void;
  onPush(force: boolean): void;
}

export function CloudUploadForm({
  documents,
  selectedId,
  selectedDocument,
  current,
  isLinked,
  isIntern,
  cloudAhead,
  loaded,
  busy,
  task,
  pushHint,
  commitMessage,
  onSelectDocument,
  onCommitMessageChange,
  onPush,
}: Props) {
  return (
    <section data-tour="cloud-upload-form" className="workspace-compose min-w-0 rounded-xl bg-muted p-5">
      <header>
        <h2 className="text-base font-semibold tracking-tight">{t("remote.save_to_cloud")}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {t("remote.save_to_cloud_description")}
        </p>
      </header>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <label htmlFor="cloud-doc-select" className="text-sm font-medium">
            {t("remote.document_label")}
          </label>
          <Select
            value={selectedId}
            onValueChange={onSelectDocument}
            disabled={!documents.length || busy}
          >
            <SelectTrigger
              id="cloud-doc-select"
              className="w-full border-0 bg-card pl-3.5"
            >
              <SelectValue
                placeholder={
                  !loaded
                    ? t("common.loading")
                    : documents.length
                      ? t("remote.choose_document")
                      : t("remote.no_local_document")
                }
              />
            </SelectTrigger>
            <SelectContent>
              {documents.map((doc) => (
                <SelectItem key={doc.id} value={doc.id}>
                  <ParsedItalic text={doc.title || t("remote.untitled")} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedDocument && loaded && (
            <div role="status" className="text-sm">
              <p className="font-medium">
                {isIntern
                  ? t("remote.kp_local")
                  : cloudAhead
                    ? t("remote.cloud_changed")
                    : isLinked
                      ? t("remote.linked_cloud")
                      : current
                        ? t("remote.replaces_cloud_slot")
                        : t("remote.ready_first_backup")}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {cloudAhead
                  ? t("remote.cloud_ahead_hint")
                  : isLinked
                    ? t("remote.linked_save_hint")
                    : t("remote.save_review_hint")}
              </p>
            </div>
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
            <span className="text-[11px] font-normal text-muted-foreground">
              {[...commitMessage].length}/255
            </span>
          </label>
          <Textarea
            id="cloud-commit-message"
            value={commitMessage}
            onChange={(event) => onCommitMessageChange(event.target.value)}
            maxLength={255}
            rows={2}
            placeholder={t("remote.commit_placeholder")}
            disabled={busy}
            className="min-h-16 resize-y bg-card"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            id="cloud-push-readiness"
            role="status"
            className="text-xs text-muted-foreground"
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
        {current && (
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
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-muted-foreground">
            {t("remote.advisor_review_ready")}
          </p>
          <Button variant="secondary" size="sm" asChild>
            <Link to="/dashboard/submissions">
              {t("remote.open_review_request")}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
