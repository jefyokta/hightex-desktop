import { useCallback, useEffect, useRef, useState } from "react";
import { ScanText, X } from "lucide-react";
import { useScan } from "@/hooks/use-scan";
import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { exportCloudArtifact } from "@/cloud/academic-data";
import { readSnapshot } from "@/review/snapshot-reader";
import { createArchiveScanSnapshot } from "@/scanner/snapshot";
import { observeDocumentSources } from "@/editor/storage/document-source-observer";
import {
  submissionDocumentProblems,
  type SubmissionDocumentProblem,
} from "../../../shared/submission-document";
import { Button } from "../ui/button";
import { Disclosure } from "../ui/disclosure";
import { t } from "@/utils/lang";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import type { ScanDiagnostic } from "@hightex/scanner";
import { submissionContentFindings } from "@/review/submission-content-findings";
import {
  archiveDiagnosticForEditor,
  archiveScannerOffsets,
  checkedChapterRevisions,
  submissionFindingRoute,
} from "@/review/submission-check-navigation";
import {
  readSubmissionRevisionWork,
  type SubmissionRevisionWork,
} from "@/review/submission-revision-work";

interface CheckedDocument {
  sha256: string;
  problems: SubmissionDocumentProblem[];
  chapters: Record<string, string>;
  revisions: Record<string, string>;
  scannerOffsets: Record<string, number>;
  findings: ScanDiagnostic[];
  work: SubmissionRevisionWork;
}

/** Optional snapshot check; existing prepare/submit remains the validation owner. */
export function SubmissionDocumentCheck({
  documentId,
  category,
  session,
  serverDocumentId,
  recipientId,
  disabled,
}: {
  documentId: string;
  category: Category;
  session: CloudSession;
  serverDocumentId: string;
  recipientId: string;
  disabled: boolean;
}) {
  useAppLanguage();
  const [checked, setChecked] = useState<CheckedDocument>();
  const [stale, setStale] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const capture = useRef<AbortController>();
  const read = useCallback(async () => {
    const controller = new AbortController();
    capture.current?.abort();
    capture.current = controller;
    const observation = observeDocumentSources(
      [documentId],
      () => {
        if (!controller.signal.aborted) setStale(true);
      },
      controller.signal,
      { ignoreFileMetadata: true },
    );
    try {
      await observation.ready;
      controller.signal.throwIfAborted();
      if (await useIPC("editor").editor.has(documentId))
        throw Error("Open editor");
      const artifact = await exportCloudArtifact(
        documentId,
        session,
        serverDocumentId,
      );
      controller.signal.throwIfAborted();
      const snapshot = await readSnapshot(artifact.file, {
        kind: "local",
        filename: "submission-check.hightex",
      });
      controller.signal.throwIfAborted();
      if (String(snapshot.document.category) !== String(category.id))
        throw Error("Category changed during capture");
      if (
        (await useIPC("hightex").hightex.cloud.context()).sessionId !==
        session.sessionId
      )
        throw Error("Session changed");
      const context = createArchiveScanSnapshot(snapshot, category);
      const [findings, revisions] = await Promise.all([
        submissionContentFindings(snapshot, category, {
          signal: controller.signal,
          verifyRendered: true,
        }),
        checkedChapterRevisions(
          snapshot,
          context.chapters.map((chapter) => chapter.id),
        ),
      ]);
      let work: SubmissionRevisionWork;
      try {
        work = await readSubmissionRevisionWork(
          documentId,
          recipientId,
          useIPC("hightex").hightex,
          controller.signal,
        );
      } catch (error) {
        controller.signal.throwIfAborted();
        if (
          error instanceof Error &&
          /session_changed|not_authenticated/.test(error.message)
        )
          throw error;
        work = { checked: false, items: [] };
      }
      controller.signal.throwIfAborted();
      if (
        (await useIPC("hightex").hightex.cloud.context()).sessionId !==
        session.sessionId
      )
        throw Error("Session changed");
      setChecked({
        sha256: snapshot.sha256,
        problems: submissionDocumentProblems({
          title: snapshot.document.title,
          profile: snapshot.document.profile,
          chapters: snapshot.chapters,
        }),
        chapters: Object.fromEntries(
          context.chapters.map((chapter) => [chapter.id, chapter.title]),
        ),
        findings,
        revisions,
        scannerOffsets: archiveScannerOffsets(snapshot, category),
        work,
      });
      return context;
    } catch (error) {
      observation.stop();
      throw error;
    }
  }, [documentId, category, session, serverDocumentId, recipientId]);
  const scan = useScan(read);
  useEffect(() => () => capture.current?.abort(), []);
  const scanning = scan.status === "scanning";
  const diagnostics = [
    ...scan.diagnostics.map((diagnostic) =>
      archiveDiagnosticForEditor(diagnostic, checked?.scannerOffsets ?? {}),
    ),
    ...(checked?.findings ?? []),
  ];
  const count =
    (checked?.problems.length ?? 0) +
    diagnostics.length +
    (checked?.work.items.length ?? 0);
  const status = stale
    ? "stale"
    : scan.status === "done"
      ? checked
        ? count
          ? "findings"
          : checked.work.checked
            ? "clear"
            : "partial"
        : "idle"
      : scan.status;
  const run = () => {
    capture.current?.abort();
    setChecked(undefined);
    setStale(false);
    setExpanded(false);
    void scan.run();
  };
  const cancel = () => {
    capture.current?.abort();
    scan.cancel();
    setChecked(undefined);
  };
  const openEditor = async (diagnostic?: ScanDiagnostic) => {
    const route =
      diagnostic && checked
        ? submissionFindingRoute(documentId, diagnostic, checked.revisions)
        : undefined;
    try {
      await useIPC("editor").editor.open(documentId, undefined, route);
    } catch {
      toast.error(t("dashboard.open_failed"));
    }
  };

  return (
    <div
      data-submission-document-check
      data-status={status}
      className="mt-3 space-y-2 border-t pt-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-xs text-muted-foreground">
          {t(`submission_check.${status}`, { count })}
        </p>
        <Button
          type="button"
          data-submission-check-action
          size="sm"
          variant="outline"
          disabled={!scanning && disabled}
          onClick={scanning ? cancel : run}
        >
          {scanning ? (
            <X className="size-3.5" />
          ) : (
            <ScanText className="size-3.5" />
          )}
          {t(scanning ? "common.cancel" : "submission_check.action")}
        </Button>
      </div>
      {checked && scan.status === "done" && !stale && count > 0 && (
        <Disclosure
          label={t("submission_check.details")}
          open={expanded}
          onOpenChange={setExpanded}
        >
          <ul className="space-y-2 py-2 text-xs">
            {checked.problems.map((problem) => (
              <li key={problem}>{t(`submission_check.problem.${problem}`)}</li>
            ))}
            {diagnostics.map((diagnostic, index) => (
              <li key={index}>
                <button
                  type="button"
                  className="text-left underline-offset-4 hover:underline"
                  data-submission-finding
                  onClick={() => void openEditor(diagnostic)}
                >
                  {diagnostic.chapterId && (
                    <span className="font-medium">
                      {checked.chapters[diagnostic.chapterId] ||
                        diagnostic.chapterId}{" "}
                      ·{" "}
                    </span>
                  )}
                  {diagnostic.message}
                </button>
              </li>
            ))}
            {checked.work.items.map((item) => (
              <li key={item.revision.id}>
                <Link
                  className="underline underline-offset-4"
                  data-submission-revision-work
                  to={`/dashboard/submissions/${encodeURIComponent(item.documentId)}/${encodeURIComponent(item.submissionId)}?panel=revisions`}
                >
                  {t("submission_check.pending_revision", {
                    submission: item.submissionId,
                  })}{" "}
                  · {item.revision.instruction}
                </Link>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => void openEditor()}
          >
            {t("submission_check.open_editor")}
          </Button>
        </Disclosure>
      )}
      {checked && scan.status === "done" && !stale && !checked.work.checked && (
        <p className="text-xs text-muted-foreground">
          {t("submission_check.revisions_unknown")}
        </p>
      )}
      {checked && scan.status === "done" && !stale && (
        <p
          data-submission-check-scope
          className="text-xs text-muted-foreground"
        >
          {t("submission_check.scope")}
        </p>
      )}
    </div>
  );
}
