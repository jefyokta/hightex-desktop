import { formatDate } from "@/components/cloud/version-time";
import { useCloudDocumentLabels, useCloudDocumentSelection } from "./use-cloud-document-selection";
import { useDocumentEditorOpen } from "@/hooks/use-document-editor-open";
import { useIPC } from "@/hooks/use-ipc";
import { useCallback, useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { toast } from "sonner";
import { CloudError } from "@/exception/cloud-error";
import { CategoryPackageUnavailable } from "@/exception/category-package-error";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import {
  downloadCloudDocument,
  type CloudDownloadTarget,
} from "@/cloud/document-download";
import { uploadCloudDocument } from "@/cloud/document-upload";
import {
  readCloudDocuments,
  type CloudDocumentsSnapshot,
} from "@/cloud/documents";
import { confirm } from "@/utils/confirm";
import { t } from "@/utils/lang";

export type RemoteDocumentTask =
  | { kind: "refresh" }
  | { kind: "push"; force: boolean }
  | { kind: "pull"; sha?: string };

export interface RemoteDocumentNotice {
  message: string;
  action?: { label: string; run(): void };
}

/** Unsent commit messages survive reconnects until the account or workspace changes. */
export function useCloudDraft() {
  const selection = useCloudDocumentSelection();
  const workspace = useOutletContext<{
    cloudNotes: React.MutableRefObject<Map<string, string>>;
  } | null>();
  const [notes, setNotes] = useState(
    () => workspace?.cloudNotes.current ?? new Map<string, string>(),
  );
  useEffect(() => {
    if (workspace) workspace.cloudNotes.current = notes;
  }, [notes, workspace]);
  const { selectedId } = selection;
  const setCommitMessage = (message: string) => {
    setNotes((previous) => {
      const next = new Map(previous);
      if (message) next.set(selectedId, message);
      else next.delete(selectedId);
      return next;
    });
  };
  return { ...selection, commitMessage: notes.get(selectedId) ?? "", setCommitMessage };
}

/** The Cloud download helper owns file installation and rollback, even if the view unmounts. */
export function useRemoteDocuments(online: boolean, draft: ReturnType<typeof useCloudDraft>) {
  const alive = useRef(true);
  const operation = useRef(false);
  const [snapshot, setSnapshot] = useState<CloudDocumentsSnapshot>();
  const {
    selectedId,
    setSelectedId,
    selectDefault,
    commitMessage,
    setCommitMessage,
  } = draft;
  const [task, setTask] = useState<RemoteDocumentTask | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState<RemoteDocumentNotice | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const isCurrent = useCallback(async (session: CloudSession) => {
    if (!alive.current) return false;
    return (
      (await useIPC("hightex").hightex.cloud.context()).sessionId ===
      session.sessionId
    );
  }, []);

  const ensureCurrent = async (session: CloudSession) => {
    if (!(await isCurrent(session))) throw new CloudError("session_changed");
  };

  const load = useCallback(async () => {
    const next = await readCloudDocuments();
    if (!(await isCurrent(next.session))) return;
    setSnapshot(next);
    const current = next.commits.find((commit) => commit.type === "current");
    selectDefault(next.documents, next.bindings, current?.document_id);
  }, [isCurrent, selectDefault]);

  const run = useCallback(
    async (task: RemoteDocumentTask, action: () => Promise<void>) => {
      if (!online || operation.current) return;
      operation.current = true;
      setTask(task);
      setNotice(null);
      try {
        await action();
      } catch (cause) {
        if (alive.current)
          setNotice({
            message: cause instanceof CategoryPackageUnavailable || cause instanceof ShouldNotified
              ? cause.description
              : CloudError.from(cause).description,
          });
      } finally {
        operation.current = false;
        if (alive.current) setTask(null);
      }
    },
    [online],
  );

  const refresh = useCallback(
    () =>
      run({ kind: "refresh" }, async () => {
        setLoaded(false);
        await load();
        if (alive.current) setLoaded(true);
      }),
    [load, run],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const documents = snapshot?.documents ?? [];
  const labels = useCloudDocumentLabels(documents, snapshot?.categories ?? []);
  const current = snapshot?.commits.find((commit) => commit.type === "current");
  const archives =
    snapshot?.commits.filter(
      (commit) => commit.type !== "current" && commit.sha256,
    ) ?? [];
  const selectedDocument = documents.find(
    (document) => document.id === selectedId,
  );
  const { editorOpen, checkEditor } = useDocumentEditorOpen(
    online && loaded ? selectedDocument?.id : undefined,
  );
  const selectedBinding = snapshot?.bindings[selectedId];
  const isLinked = Boolean(
    current && selectedBinding?.serverDocumentId === current.document_id,
  );
  const linkedDocument =
    (isLinked ? selectedDocument : undefined) ??
    documents.find(
      (document) =>
        current &&
        snapshot?.bindings[document.id]?.serverDocumentId ===
          current.document_id,
    );
  const isIntern = Boolean(
    selectedDocument &&
    (selectedDocument.config.intern ||
      snapshot?.categories.find(
        (category) => String(category.id) === selectedDocument.category,
      )?.variant === "intern"),
  );
  const cloudAhead = Boolean(
    isLinked && selectedBinding?.baseSha256 !== current?.sha256,
  );
  const busy = task !== null;

  const download = async (target: CloudDownloadTarget = { kind: "latest" }) => {
    if (
      !loaded ||
      !snapshot ||
      !current ||
      (target.kind === "restore" && !selectedDocument)
    )
      return;
    const localDocumentId =
      target.kind === "restore"
        ? selectedId
        : target.kind === "latest" && linkedDocument
          ? linkedDocument.id
          : crypto.randomUUID();

    await run(
      { kind: "pull", sha: "sha256" in target ? target.sha256 : undefined },
      async () => {
        const result = await downloadCloudDocument(
          {
            session: snapshot.session,
            serverDocumentId: current.document_id,
            localDocumentId,
            categories: snapshot.categories,
            target,
          },
          {
            ensureCurrent: () => ensureCurrent(snapshot.session),
            confirmReplacement: (document) =>
              confirm({
                title: t("remote.replace_local_title", {
                  title: labels.label(document),
                }),
                desc: target.kind === "restore"
                  ? t("remote.replace_history", {
                      date: formatDate(
                        archives.find((entry) => entry.sha256 === target.sha256)?.created_at,
                      ),
                    })
                  : t("remote.replace_latest"),
                confirmText: t("remote.replace_local"),
                destructive: true,
              }),
          },
        );
        if (!alive.current) return;
        switch (result.status) {
          case "cancelled":
            return;
          case "unavailable":
            toast.info(t("remote.cloud_version_unavailable"));
            return;
          case "rollback-failed":
            setNotice({
              message: t("remote.rollback_failed"),
            });
            return;
          case "saved":
            // Preserve any document the user selected during the download.
            setSelectedId(previous =>
              previous === selectedId ? result.document.id : previous,
            );
            toast.success(t("remote.saved_local", { title: result.document.title }));
            await load();
        }
      },
    );
  };

  const push = async (force = false) => {
    if (!snapshot || !selectedDocument || !loaded) return;
    await run({ kind: "push", force }, async () => {
      if (isIntern) throw new CloudError("kp_unsupported");
      if (await checkEditor(selectedId))
        throw new CloudError("editor_open");
      const replace = Boolean(current && !isLinked);
      if (force && !current) return;
      if (
        (force || replace) &&
        !(await confirm({
          title: t("remote.replace_cloud_title", {
            title: labels.label(selectedDocument),
          }),
          desc: t(force ? "remote.replace_cloud_force" : "remote.replace_cloud_description"),
          confirmText: t("remote.replace_cloud"),
          destructive: true,
        }))
      )
        return;

      if ((force || replace) && (await checkEditor(selectedId)))
        throw new CloudError("editor_open");
      const response = await uploadCloudDocument(
        {
          session: snapshot.session,
          documentId: selectedId,
          current,
          message: commitMessage,
          replace,
          force,
        },
        () => ensureCurrent(snapshot.session),
      );
      if (response.status === "conflict") {
        setNotice({
          message: t(response.requiresPull ? "remote.pull_required" : "remote.conflict"),
          action: {
            label: t(response.requiresPull ? "remote.pull_latest" : "remote.download_copy"),
            run: () => void download({ kind: response.requiresPull ? "latest" : "copy" }),
          },
        });
        return;
      }
      if (!alive.current) return;
      if (response.datesPending) {
        setNotice({ message: t("remote.dates_pending") });
      } else {
        toast.success(t(response.changed ? "remote.saved_cloud" : "remote.cloud_unchanged"));
      }
      setCommitMessage("");
      await load();
    });
  };

  function pushHint() {
    if (!online) return t("remote.offline_save");
    if (busy) return t("submission_student.readiness.busy");
    if (!loaded || !snapshot)
      return t("remote.refresh_first");
    if (!selectedDocument)
      return t(selectedId ? "remote.selection_missing" : "remote.select_first");
    if (isIntern)
      return t("cloud.errors.kp_unsupported");
    if (editorOpen) return t("cloud.errors.editor_open");
    return "";
  }

  return {
    documents,
    labels,
    selectedId,
    selectedDocument,
    selectedBinding,
    linkedDocument,
    current,
    archives,
    isLinked,
    isIntern,
    cloudAhead,
    commitMessage,
    setCommitMessage,
    setSelectedId,
    task,
    busy,
    loaded,
    notice,
    dismissNotice: () => setNotice(null),
    editorOpen,
    pushHint: pushHint(),
    refresh,
    download,
    push,
  };
}
