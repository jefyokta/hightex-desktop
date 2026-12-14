import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useUser } from "@/hooks/use-user";
import { useOnline } from "@/hooks/use-online";
import {
  readSnapshot,
  SnapshotReadError,
  type SnapshotReadModel,
} from "@/review/snapshot-reader";
import { snapshotCache } from "@/review/snapshot-cache";
import { SubmissionSnapshotViewer } from "@/components/submission/snapshot-viewer";
import { LoginGate } from "@/components/login-gate";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/utils/lang";
import { SubmissionReviewResult } from "@/components/submission/review-result";
import { useWorkspaces } from "@/hooks/use-workspaces";

export const Review = () => {
  const { documentId, submissionId } = useParams();
  const [searchParams] = useSearchParams();
  const panel = searchParams.get("panel");
  const { key: navigationKey } = useLocation();
  const { user } = useUser();
  const online = useOnline();
  const { state } = useWorkspaces();
  const local =
    !state ||
    state.profiles.find((profile) => profile.id === state.activeId)?.type ===
      "local";
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState<SnapshotReadModel>();
  const [error, setError] = useState<string>();
  const [accessDenied, setAccessDenied] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const denyAccess = (code: SubmissionErrorCode) => {
    setAccessDenied(true);
    snapshotCache.clear();
    setSnapshot(undefined);
    setError(t(`submission_review.errors.${code}`));
  };

  useEffect(() => {
    setReviewOpen(panel === "review");
  }, [navigationKey, panel]);

  useEffect(() => {
    let canceled = false;
    setSnapshot(undefined);
    setError(undefined);
    setAccessDenied(false);
    if (local || !user || !online || !documentId || !submissionId) return;
    const load = async () => {
      const context = await useIPC("hightex").hightex.submission.context();
      if (canceled) return;
      if (!context.ok) {
        setError(t(`submission_review.errors.${context.error.code}`));
        return;
      }
      const detail = await useIPC("hightex").hightex.submission.detail({
        sessionId: context.data.sessionId,
        documentId,
        submissionId,
      });
      if (canceled) return;
      if (!detail.ok) {
        denyAccess(detail.error.code);
        return;
      }
      if (detail.data.submission.snapshotPurgedAt) {
        snapshotCache.clear();
        setError(t("submission_review.archive_purged"));
        return;
      }
      const response = await useIPC("hightex").hightex.submission.file({
        sessionId: context.data.sessionId,
        documentId,
        submissionId,
      });
      if (canceled) return;
      if (!response.ok) {
        setError(t(`submission_review.errors.${response.error.code}`));
        return;
      }
      // Always request the file first to recheck server access, even on a cache hit.
      const download = response.data;
      const model =
        snapshotCache.get(download) ??
        (await readSnapshot(download.file, {
          kind: "submission",
          session: download.session,
          documentId: download.documentId,
          submissionId: download.submissionId,
          sha256: download.sha256,
        }));
      if (canceled) return;
      const current = await useIPC("hightex").hightex.submission.context();
      if (canceled) return;
      if (
        !current.ok ||
        current.data.sessionId !== download.session.sessionId
      ) {
        snapshotCache.clear();
        setError(t("submission_review.errors.session_changed"));
        return;
      }
      snapshotCache.put(model);
      setSnapshot(model);
    };
    void load().catch((error) => {
      if (!canceled)
        setError(
          t(
            `submission_review.errors.${error instanceof SnapshotReadError ? error.code : "request_failed"}`,
          ),
        );
    });
    return () => {
      canceled = true;
    };
  }, [local, user, online, documentId, submissionId]);

  useEffect(() => {
    if (local || !user || !online) snapshotCache.clear();
    return () => {
      snapshotCache.clear();
    };
  }, [local, user, online]);

  if (local || !user) return <LoginGate />;
  if (!online)
    return (
      <Alert variant="warning">
        <AlertDescription>{t("submission_review.offline")}</AlertDescription>
      </Alert>
    );
  if (error)
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/dashboard/submissions">{t("submission_review.back")}</Link>
        </Button>
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        {!accessDenied && documentId && submissionId && (
          <SubmissionReviewResult
            showRevisions
            key={`${user.id}:${documentId}:${submissionId}`}
            documentId={documentId}
            submissionId={submissionId}
            onAccessDenied={denyAccess}
          />
        )}
      </div>
    );
  if (
    !snapshot ||
    snapshot.source.kind !== "submission" ||
    snapshot.source.documentId !== documentId ||
    snapshot.source.submissionId !== submissionId ||
    snapshot.source.session.accountId !== String(user.id)
  )
    return <div className="h-96 animate-pulse rounded-xl bg-foreground/4" />;
  return (
    <div className="space-y-4">
      <SubmissionSnapshotViewer
        key={`${snapshot.source.session.sessionId}:${submissionId}:${snapshot.sha256}`}
        snapshot={snapshot}
        revisionRequest={panel === "revisions" ? navigationKey : undefined}
        onAccessDenied={denyAccess}
        onReview={() => setReviewOpen(true)}
        onBack={() => navigate("/dashboard/submissions")}
      />
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent
          data-submission-review-dialog
          className="workspace-dialog grid max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-4xl"
        >
          <DialogHeader className="shrink-0 px-6 pt-5 pr-12">
            <DialogTitle>{t("submission_student.review_result")}</DialogTitle>
            <DialogDescription>
              {t("submission_review.review_dialog_description")}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-6 py-4">
            <SubmissionReviewResult
              showTitle={false}
              key={`${user.id}:${documentId}:${submissionId}`}
              documentId={documentId!}
              submissionId={submissionId!}
              onAccessDenied={denyAccess}
            />
          </div>
          <DialogFooter className="workspace-dialog-actions">
            <Button
              size="sm"
              variant="secondary"
              data-submission-review-done
              onClick={() => setReviewOpen(false)}
            >
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
