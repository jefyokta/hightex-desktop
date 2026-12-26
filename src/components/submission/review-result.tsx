import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../ui/dialog";
import { Input } from "../ui/input";
import { NativeSelect } from "../ui/native-select";
import { t } from "@/utils/lang";
import { SubmissionStatusBadge } from "./submission-status";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { GuidanceRevisions } from "./guidance-revisions";

interface ReviewProps {
  documentId: string;
  submissionId: string;
  onAccessDenied?(code: SubmissionErrorCode): void;
  showRevisions?: boolean;
  showTitle?: boolean;
}

export function useAdvisorReview({
  documentId,
  submissionId,
  onAccessDenied,
  enabled = true,
}: ReviewProps & { enabled?: boolean }) {
  const [card, setCard] = useState<GuidanceCardEntry>({ stage: null, chapters: null, summary: null });
  const [completing, setCompleting] = useState(false);
  const [state, setState] = useState<AdvisorReviewState>();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(true);
  const operation = useRef(false);
  const generation = useRef(0);
  const current = useRef<AdvisorReviewState>();
  const denied = useRef(onAccessDenied);
  denied.current = onAccessDenied;

  const showError = (code: SubmissionErrorCode) => {
    setError(t(`submission_review.errors.${code}`));
    if (
      [
        "forbidden",
        "not_authenticated",
        "session_changed",
        "not_found",
      ].includes(code)
    )
      denied.current?.(code);
  };
  const applyState = (next: AdvisorReviewState) => {
    const pending = current.current?.pending;
    if (
      pending?.action === "comment" &&
      !next.pending &&
      next.comments.some(
        (comment) =>
          !pending.baselineCommentIds.includes(comment.id) &&
          comment.text === pending.comment &&
          comment.authorId === next.session.accountId,
      )
    )
      setDraft((value) => (value === pending.comment ? "" : value));
    if (next.pending?.action === "comment")
      setDraft(next.pending.comment ?? "");
    current.current = next;
    setState(next);
    if (next.submission.status === "reviewed" || next.pending) setCompleting(false);
  };
  const load = async (request: number) => {
    const context = await useIPC("hightex").hightex.submission.context();
    if (generation.current !== request) return;
    if (!context.ok) {
      current.current = undefined;
      setState(undefined);
      return showError(context.error.code);
    }
    const response = await useIPC("hightex").hightex.submission.advisor.state({
      sessionId: context.data.sessionId,
      documentId,
      submissionId,
    });
    if (generation.current !== request) return;
    if (response.ok) applyState(response.data);
    else {
      current.current = undefined;
      setState(undefined);
      showError(response.error.code);
    }
  };

  useEffect(() => {
    const request = ++generation.current;
    current.current = undefined;
    setState(undefined);
    setCompleting(false);
    setCard({ stage: null, chapters: null, summary: null });
    setDraft("");
    setError(undefined);
    setBusy(true);
    if (!enabled) return;
    void load(request)
      .catch(() => {
        if (generation.current === request) showError("request_failed");
      })
      .finally(() => {
        if (generation.current === request) setBusy(false);
      });
    return () => {
      // This is a request counter, not a DOM ref.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++;
    };
    // Each target owns its load; refresh and writes use the same generation guard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, submissionId, enabled]);

  const run = async (action?: AdvisorReviewAction) => {
    if (operation.current) return;
    operation.current = true;
    const request = generation.current;
    setBusy(true);
    setError(undefined);
    try {
      if (!action) {
        await load(request);
        return;
      }
      const selected = current.current;
      if (!selected) return;
      if (generation.current !== request) return;
      const response = await useIPC(
        "hightex",
      ).hightex.submission.advisor.action({
        sessionId: selected.session.sessionId,
        documentId,
        submissionId,
        requestId: crypto.randomUUID(),
        action,
        ...(action === "complete" && (card.stage || card.chapters?.trim() || card.summary?.trim())
          ? { guidanceCard: card } : {}),
        ...(action === "comment" ? { comment: draft } : {}),
      });
      if (generation.current !== request) return;
      if (response.ok) {
        applyState(response.data);
        if (action === "comment" && !response.data.pending) setDraft("");
      } else {
        await load(request);
        if (generation.current === request) showError(response.error.code);
      }
    } catch {
      if (generation.current === request) {
        showError("request_failed");
        // Read only: a lost IPC response must never trigger another POST.
        await load(request).catch(() => {});
      }
    } finally {
      operation.current = false;
      if (generation.current === request) setBusy(false);
    }
  };
  return { state, busy, error, draft, setDraft, run, card, setCard, completing, setCompleting };
}

export function SubmissionReviewResult(props: ReviewProps) {
  const review = useAdvisorReview(props);
  return <ReviewControls {...props} review={review} />;
}

export function ReviewControls({
  review, documentId, submissionId, onAccessDenied, showTitle = true, showRevisions = false, suggestions = [],
  blockComplete = false, unsentInstruction = false,
}: ReviewProps & {
  review: ReturnType<typeof useAdvisorReview>;
  suggestions?: string[];
  blockComplete?: boolean;
  unsentInstruction?: boolean;
}) {
  const { state, busy, error, draft, setDraft, run, card, setCard, completing, setCompleting } = review;
  const count = [...draft].length;
  const canWrite = state?.canReview && state.active && !state.pending && !busy;
  const cannotComplete = !canWrite || Boolean(draft.trim()) || blockComplete || unsentInstruction;
  return (
    <section className="space-y-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {showTitle && (
          <h2 className="text-base font-semibold">{t("submission_student.review_result")}</h2>
        )}
        <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
          {state && <SubmissionStatusBadge status={state.submission.status} />}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void run()}
          >
            <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} />
            {t("submission_review.refresh")}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {state?.submission.recipientName && (
        <p className="text-sm text-muted-foreground">
          {t("submission_student.recipient")}: {state.submission.recipientName}
        </p>
      )}
      {state?.submission.snapshotPurgedAt && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("submission_review.archive_purged")}
        </p>
      )}
      {state?.pending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t(
            state.pending.mismatch
              ? "submission_advisor.mismatch"
              : "submission_review.errors.outcome_unknown",
          )}
        </p>
      )}
      {state &&
        (
          <div className="space-y-3">
            {state.submission.reviewedAt && (
              <p className="text-xs text-muted-foreground">
                {new Date(state.submission.reviewedAt).toLocaleString()}
              </p>
            )}
            {!state.comments.length && (
              <p className="text-sm text-muted-foreground">
                {t(
                  state.submission.status === "reviewed"
                    ? "submission_student.no_comments"
                    : "submission_advisor.no_comments",
                )}
              </p>
            )}
            {state.comments.map((comment) => (
              <div
                key={comment.id}
                className="space-y-1 rounded-lg bg-muted p-3"
              >
                <p className="text-xs text-muted-foreground">
                  {comment.author || t("submission_student.advisor")}
                  {comment.createdAt &&
                  !Number.isNaN(Date.parse(comment.createdAt))
                    ? ` · ${new Date(comment.createdAt).toLocaleString()}`
                    : ""}
                </p>
                <p className="text-sm whitespace-pre-wrap">{comment.text}</p>
              </div>
            ))}
          </div>
        )}
      {state?.canReview &&
        state.active &&
        state.submission.status === "waiting_for_review" && (
          <Button
            size="sm"
            className="workspace-primary"
            disabled={!canWrite}
            onClick={() => void run("start")}
          >
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            {t("submission_advisor.start")}
          </Button>
        )}
      {state?.canReview &&
        state.active &&
        state.submission.status === "on_review" && (
          <div className="space-y-3">
            <div className="space-y-2">
              <label htmlFor="review-comment" className="text-sm font-medium">
                {t("submission_advisor.comment")}
              </label>
              <Textarea
                id="review-comment"
                value={draft}
                disabled={!canWrite}
                onChange={(event) => setDraft(event.target.value)}
                aria-describedby="review-comment-count"
              />
              <p
                id="review-comment-count"
                className={`text-xs ${count > 200 ? "text-destructive" : "text-muted-foreground"}`}
              >
                {count}/200
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="workspace-primary"
                disabled={!canWrite || !draft.trim() || count > 200}
                onClick={() => void run("comment")}
              >
                {t("submission_advisor.send")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={cannotComplete}
                onClick={() => setCompleting(true)}
              >
                {t("submission_advisor.complete")}
              </Button>
            </div>
            {unsentInstruction && <p className="text-xs">{t("guidance_card.unsent")}</p>}
            {draft.trim() && (
              <p className="text-xs text-muted-foreground">
                {t("submission_advisor.unsent")}
              </p>
            )}
          </div>
        )}
      <Dialog open={completing} onOpenChange={setCompleting}>
        <DialogContent className="max-h-[90vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>{t("submission_advisor.complete_title")}</DialogTitle>
            <DialogDescription>{t("submission_advisor.complete_description")}</DialogDescription>
            <p className="text-sm text-muted-foreground">{t("guidance_card.optional")}</p>
          </DialogHeader>
          <fieldset className="space-y-3 text-sm" disabled={!canWrite}>
            <label className="block">{t("guidance_card.stage")}
              <NativeSelect value={card.stage ?? ""} onChange={event => setCard({
                ...card, stage: (event.target.value || null) as GuidanceCardEntry["stage"],
              })}>
                <option value="">{t("guidance_card.by_date")}</option>
                <option value="proposal">{t("forms.proposal")}</option>
                <option value="defense">{t("forms.defense")}</option>
              </NativeSelect>
            </label>
            <label className="block">{t("guidance_card.chapters")}
              <Input maxLength={100} value={card.chapters ?? ""} onChange={event => setCard({ ...card, chapters: event.target.value })} />
            </label>
            {suggestions.length > 0 && <Button type="button" variant="outline" size="sm"
              onClick={() => setCard({ ...card, chapters: suggestions.join(", ").slice(0,100) })}>
              {t("guidance_card.suggest")}
            </Button>}
            <label className="block">{t("guidance_card.summary")}
              <Textarea maxLength={1000} value={card.summary ?? ""} onChange={event => setCard({ ...card, summary: event.target.value })} />
            </label>
            {error && <p role="alert">{error}</p>}
          </fieldset>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setCompleting(false)}>{t("common.close")}</Button>
            <Button disabled={cannotComplete} onClick={() => void run("complete")}>{t("submission_advisor.complete")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {state && (showRevisions || state.submission.snapshotPurgedAt) && (
        <GuidanceRevisions
          onAccessDenied={onAccessDenied}
          target={{
            sessionId: state.session.sessionId,
            documentId,
            submissionId,
          }}
        />
      )}
    </section>
  );
};
