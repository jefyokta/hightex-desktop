import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useState } from "react";
import { Exporter } from "@/utils/htx/exporter";
import { readSnapshot } from "@/review/snapshot-reader";
import {
  compareDocumentModels,
  type DocumentComparison,
} from "@/editor/storage/document-comparison";
import { DocumentComparisonDialog } from "@/components/editor/document-comparison-dialog";
import { t } from "@/utils/lang";
import { readLocalSubmissionHistory } from "@/review/local-submission-history";
import { NativeSelect } from "@/components/ui/native-select";
import { observeDocumentSources } from "@/editor/storage/document-source-observer";
import { useOnline } from "@/hooks/use-online";
import en from "@/locales/en.json";

/** Reassignment can invalidate a previous selection even when the submission ID still matches. */
export function LocalSubmissionComparison({
  open,
  onOpenChange,
  documentId,
  previous,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  documentId: string;
  previous?: SubmissionSummary;
}) {
  const [comparison, setComparison] = useState<DocumentComparison>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [recipients, setRecipients] = useState<SubmissionSummary[]>([]);
  const [recipientId, setRecipientId] = useState("");
  const [target, setTarget] = useState<SubmissionSummary>();
  const [stale, setStale] = useState(false);
  const online = useOnline();
  useEffect(() => {
    if (!open) {
      setRecipientId("");
      setRecipients([]);
      setTarget(undefined);
      return;
    }
    const invalidate = () => {
      setComparison(undefined);
      setRecipients([]);
      setTarget(undefined);
      setRecipientId("");
      setRevision((value) => value + 1);
    };
    const session = useIPC("session").session?.onChange?.(invalidate);
    const workspace = useIPC("workspaces").workspaces?.onChange?.(invalidate);
    return () => {
      session?.();
      workspace?.();
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setComparison(undefined);
    setError(undefined);
    setStale(false);
    setTarget(undefined);
    const load = async () => {
      if (!online) throw Error(t("submission_review.offline"));
      if (await useIPC("editor").editor.has(documentId))
        throw Error(t("submission_student.errors.editor_open"));
      const api = useIPC("hightex").hightex;
      const history = await readLocalSubmissionHistory(documentId, api);
      if (!active) return;
      setRecipients(history.latest);
      const selected =
        previous ? history.items.find(item => item.id === previous.id && item.recipientId === previous.recipientId) :
        history.latest.find(item => item.recipientId === recipientId) ??
        (!previous && !recipientId && history.latest.length === 1
          ? history.latest[0]
          : undefined);
      if (!selected) {
        if (previous) throw Error(t("mentoring.no_previous"));
        return;
      }
      setTarget(selected);
      if (selected.snapshotPurgedAt)
        throw Error(t("mentoring.previous_purged"));
      const observation = observeDocumentSources(
        [documentId],
        () => {
          if (active) setStale(true);
        },
        controller.signal,
        { ignoreFileMetadata: true },
      );
      await observation.ready;
      const file = await api.submission.file({
        sessionId: history.session.sessionId,
        documentId: selected.documentId,
        submissionId: selected.id,
      });
      if (!active) return;
      if (!file.ok)
        throw Error(t(`submission_review.errors.${file.error.code}`));
      if (
        file.data.session.sessionId !== history.session.sessionId ||
        file.data.documentId !== selected.documentId ||
        file.data.submissionId !== selected.id
      )
        throw Error(t("submission_review.errors.session_changed"));
      if (await useIPC("editor").editor.has(documentId))
        throw Error(t("submission_student.errors.editor_open"));
      const local = await new Exporter(documentId).buildExport();
      if (!active) return;
      const [before, after] = await Promise.all([
        readSnapshot(file.data.file, { kind: "submission", ...file.data }),
        readSnapshot(local.buffer, {
          kind: "local",
          filename: "comparison.hightex",
        }),
      ]);
      const [mainModel, branchModel] = await Promise.all([
        before.renderModel(),
        after.renderModel(),
      ]);
      const result = await compareDocumentModels(mainModel, branchModel);
      const current = await useIPC("hightex").hightex.submission.context();
      if (!current.ok || current.data.sessionId !== history.session.sessionId)
        throw Error(t("submission_review.errors.session_changed"));
      if (active) setComparison(result);
    };
    void load()
      .catch((error) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : String(error);
        const code = message.startsWith("submission_error:")
          ? message.slice("submission_error:".length)
          : undefined;
        const known =
          code &&
          Object.prototype.hasOwnProperty.call(
            en.submission_review.errors,
            code,
          )
            ? (code as keyof typeof en.submission_review.errors)
            : undefined;
        setError(
          code === "unlinked"
            ? t("submission_student.link_first")
            : known
              ? t(`submission_review.errors.${known}`)
              : message,
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, documentId, previous, recipientId, revision, online]);

  return (
    <DocumentComparisonDialog
      open={open}
      onOpenChange={onOpenChange}
      loading={loading}
      failed={Boolean(error)}
      comparison={comparison}
      error={error}
      stale={stale}
      onRetry={() => setRevision((value) => value + 1)}
      title={t("mentoring.changes_since_submission")}
      description={t("mentoring.compare_description")}
      emptyMessage={t(
        recipients.length
          ? "mentoring.choose_submission_recipient"
          : "document_versions.submission_empty",
      )}
      controls={
        !previous &&
        (recipients.length > 1 ||
          (Boolean(recipientId) && recipients.length > 0)) ? (
          <div className="shrink-0 border-b px-4 py-2">
            <NativeSelect
              data-local-comparison-recipient
              aria-label={t("submission_student.recipient")}
              value={recipientId}
              onChange={(event) => setRecipientId(event.target.value)}
            >
              <option value="">
                {t("submission_student.choose_recipient")}
              </option>
              {recipients.map((item) => (
                <option key={item.recipientId} value={item.recipientId!}>
                  {item.recipientName ||
                    t("submission_student.recipient_unknown")}{" "}
                  · #{item.id}
                </option>
              ))}
            </NativeSelect>
          </div>
        ) : undefined
      }
      beforeLabel={
        target
          ? `${target.recipientName || t("submission_student.recipient_unknown")} · #${target.id}`
          : t("mentoring.previous")
      }
      afterLabel={t("mentoring.local_document")}
    />
  );
}
