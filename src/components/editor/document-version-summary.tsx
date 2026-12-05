import { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Chapter } from "@/editor/chapter";
import type { DocumentSaveState } from "@/editor/document/files/contracts";
import { flushDocumentChanges } from "@/editor/document/files/archive";
import { documentSaving } from "@/editor/document/files/saving";
import { documentDrafts } from "@/editor/document-drafts";
import { observeDocumentSources } from "@/editor/storage/document-source-observer";
import {
  readDocumentVersions,
  type DocumentRemoteVersions,
} from "@/cloud/document-versions";
import { useIPC } from "@/hooks/use-ipc";
import { useOnline } from "@/hooks/use-online";
import { useAppLanguage } from "@/hooks/use-app-language";
import { ShouldReport } from "@/exception/should-report";
import { t } from "@/utils/lang";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { DocumentFileStatus, describeSaveState } from "./document-file-status";

export function DocumentVersionSummary({
  open,
  onOpenChange,
  editor,
  chapter,
  state,
  onSave,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  editor: Editor | null;
  chapter: Chapter;
  state: DocumentSaveState;
  onSave(): void;
}) {
  const language = useAppLanguage();
  const online = useOnline();
  const request = useRef(0);
  const active = useRef(false);
  const sourceReady = useRef<Promise<void>>(Promise.resolve());
  const [remote, setRemote] = useState<DocumentRemoteVersions>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [localChecked, setLocalChecked] = useState<number>();
  const [checkingLocal, setCheckingLocal] = useState(false);
  const [localFailed, setLocalFailed] = useState(false);
  const documentId = chapter.document.id;
  const time = (value: number | string | null | undefined) => {
    const date = value ? new Date(value) : undefined;
    return date && Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat(language, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(date)
      : t("submission_review.not_recorded");
  };
  const load = useCallback(async () => {
    const generation = ++request.current;
    setRemote(undefined);
    setFailed(false);
    if (!online) {
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const hightex = useIPC("hightex").hightex;
      const result = await readDocumentVersions(documentId, hightex);
      if (active.current && generation === request.current) setRemote(result);
    } catch {
      if (active.current && generation === request.current) setFailed(true);
    } finally {
      if (active.current && generation === request.current) setBusy(false);
    }
  }, [documentId, online]);

  useEffect(() => {
    active.current = open;
    if (!open) {
      request.current++;
      setRemote(undefined);
      setLocalChecked(undefined);
      return;
    }
    void load();
    const invalidate = () => {
      request.current++;
      setRemote(undefined);
      setBusy(false);
      setFailed(true);
    };
    const stopSession = useIPC("session").session.onChange?.(invalidate);
    const stopWorkspace =
      useIPC("workspaces").workspaces.onChange?.(invalidate);
    const controller = new AbortController();
    const invalidateLocal = () => setLocalChecked(undefined);
    editor?.on("update", invalidateLocal);
    const observation = observeDocumentSources(
      [documentId],
      invalidateLocal,
      controller.signal,
      { ignoreFileMetadata: true },
    );
    sourceReady.current = observation.ready;
    void observation.ready.catch((cause) => {
      if (!controller.signal.aborted) {
        setLocalFailed(true);
        documentSaving.failed(cause);
      }
    });
    return () => {
      active.current = false;
      request.current++;
      stopSession?.();
      stopWorkspace?.();
      editor?.off("update", invalidateLocal);
      controller.abort();
    };
  }, [open, load, editor, documentId]);

  const checkLocal = async () => {
    if (checkingLocal) return;
    setCheckingLocal(true);
    setLocalFailed(false);
    setLocalChecked(undefined);
    try {
      await sourceReady.current;
      const source = editor?.state.doc;
      await flushDocumentChanges(documentId, editor, chapter);
      if (active.current && editor?.state.doc === source)
        setLocalChecked(Date.now());
    } catch (cause) {
      if (active.current) setLocalFailed(true);
      documentSaving.failed(cause);
    } finally {
      if (active.current) setCheckingLocal(false);
    }
  };
  const openSection = async (section: "cloud" | "submissions") => {
    try {
      await useIPC("editor").editor.openWorkspaceSection(section);
    } catch (cause) {
      throw new ShouldReport(
        "Unable to open document version workspace section: " + section,
        cause,
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto sm:max-w-xl"
        data-document-version-summary
      >
        <DialogHeader>
          <DialogTitle>{t("document_versions.title")}</DialogTitle>
          <DialogDescription>
            {t("document_versions.description")}
          </DialogDescription>
        </DialogHeader>
        <section className="space-y-2 rounded-lg border p-3">
          <h3 className="text-sm font-medium">
            {t("document_versions.workspace")}
          </h3>
          <p role="status" className="text-xs text-muted-foreground">
            {t(
              localFailed
                ? "document_versions.local_failed"
                : documentDrafts.has(documentId)
                  ? "document_versions.settings_draft"
                  : localChecked
                    ? "document_versions.local_checked"
                    : "document_versions.local_unknown",
            )}
          </p>
          {localChecked && (
            <p className="text-xs text-muted-foreground">
              {time(localChecked)}
            </p>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={checkingLocal || state.saving}
            onClick={() => void checkLocal()}
          >
            {t(
              checkingLocal
                ? "common.loading"
                : "document_versions.check_local",
            )}
          </Button>
        </section>
        <section className="rounded-lg border p-1">
          <h3 className="px-2.5 pt-2 text-sm font-medium">
            {t("document_versions.file")}
          </h3>
          <DocumentFileStatus
            state={state}
            presentation={describeSaveState(state)}
          />
          <Button
            className="mb-2 ml-2.5"
            size="sm"
            variant="outline"
            disabled={state.saving}
            onClick={onSave}
          >
            {t("editor.save.action")}
          </Button>
        </section>
        <section className="space-y-2 rounded-lg border p-3">
          <h3 className="text-sm font-medium">
            {t("document_versions.cloud")}
          </h3>
          <p role="status" className="text-xs text-muted-foreground">
            {t(
              !online
                ? "document_versions.offline"
                : busy
                  ? "common.loading"
                  : remote
                    ? `document_versions.cloud_${remote.cloud}`
                    : "document_versions.remote_unknown",
            )}
          </p>
          {remote?.commit && (
            <p className="text-xs text-muted-foreground">
              {t("document_versions.cloud_time", {
                date: time(remote.commit.updated_at),
              })}
            </p>
          )}
          {remote && (
            <p className="text-xs text-muted-foreground">
              {t("document_versions.local_not_compared")}
            </p>
          )}
          {failed && online && (
            <p role="alert" className="text-xs text-muted-foreground">
              {t("document_versions.remote_failed")}
            </p>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void openSection("cloud")}
          >
            {t("document_versions.manage_cloud")}
          </Button>
        </section>
        <section className="space-y-3 rounded-lg border p-3">
          <h3 className="text-sm font-medium">
            {t("document_versions.submissions")}
          </h3>
          {!remote?.submissions ? (
            <p className="text-xs text-muted-foreground">
              {t("document_versions.submission_unknown")}
            </p>
          ) : !remote.submissions.length ? (
            <p className="text-xs text-muted-foreground">
              {t("document_versions.submission_empty")}
            </p>
          ) : (
            remote.submissions.map((item) => (
              <div key={item.id} className="space-y-1 text-xs">
                <p className="font-medium">
                  #{item.id} ·{" "}
                  {item.recipientName ||
                    t("submission_student.recipient_unknown")}
                </p>
                <p>
                  {t(`submission_review.status.${item.status}`)} ·{" "}
                  {time(item.createdAt)}
                </p>
                {item.snapshotPurgedAt && (
                  <p className="text-muted-foreground">
                    {t("document_versions.snapshot_unavailable")}
                  </p>
                )}
              </div>
            ))
          )}
          <p className="text-xs text-muted-foreground">
            {t("document_versions.immutable_hint")}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void openSection("submissions")}
          >
            {t("document_versions.manage_submissions")}
          </Button>
        </section>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {remote &&
              t("document_versions.checked", { date: time(remote.checkedAt) })}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !online}
            onClick={() => void load()}
          >
            {t("document_versions.refresh")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
