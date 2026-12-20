import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/core";
import type { RevisionAnchor } from "../../../shared/guidance-contract";
import {
  ArrowLeft,
  Download,
  FileDown,
  Eye,
  Layout,
  LockKeyhole,
  MessageSquareText,
  RefreshCw,
  ZoomIn,
} from "lucide-react";
import type { SnapshotReadModel } from "@/review/snapshot-reader";
import { resolveDocumentProfile } from "@/utils/document-profile";
import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Slider } from "../ui/slider";
import { Switch } from "../ui/switch";
import { Alert, AlertDescription } from "../ui/alert";
import { PreviewFrame } from "./preview-frame";
import { SubmissionComparisonDialog } from "./submission-comparison-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RevisionWork } from "./revision-work";
import { RevisionList } from "./guidance-revisions";
import { useGuidanceRevisions } from "@/hooks/use-guidance-revisions";
import { ReviewControls, useAdvisorReview } from "./review-result";
import { useReviewMarks, ReviewMarkPopup } from "./review-marks";
import { RevisionSourceDialog } from "./revision-source-dialog";
import { resolveRevisionAnchor } from "@/review/revision-anchor";
import { SnapshotReferenceList } from "@/components/citation/snapshot-reference-list";
import type { UsageLocation } from "@/editor/document/reference-usage";
import { toast } from "sonner";
import { paginationReport } from "@/editor/pagination/report-error";
import { ShouldReport } from "@/exception/should-report";

function previewMessage(failure: SnapshotPreviewFailure) {
  if (failure.minDesktopVersion)
    return t("category_page.desktop_update_required", { version: failure.minDesktopVersion });
  if (failure.description) return failure.description;
  switch (failure.error) {
    case "snapshot_category_missing":
    case "session_changed":
    case "not_authenticated":
    case "forbidden":
    case "integrity_failed":
    case "not_found":
    case "request_failed":
    case "invalid_response":
      return t(`submission_review.errors.${failure.error}`);
    default:
      return t("submission_review.errors.preview_failed");
  }
}

function accessError(code: string) {
  return code === "forbidden" || code === "session_changed" || code === "not_authenticated" ||
    code === "integrity_failed" || code === "not_found";
}

export const SubmissionSnapshotViewer = ({
  snapshot,
  onBack,
  onAccessDenied,
  onReview,
  reviewRequest,
  revisionRequest,
}: {
  snapshot: SnapshotReadModel;
  onBack(): void;
  onAccessDenied?(code: SubmissionErrorCode): void;
  onReview?: boolean;
  reviewRequest?: string;
  revisionRequest?: string;
}) => {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [frameKey, setFrameKey] = useState(() => crypto.randomUUID());
  const [zoom, setZoom] = useState(40);
  const [layoutIndicator, setLayoutIndicator] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [formatVersion, setFormatVersion] = useState<string>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const profile = resolveDocumentProfile(snapshot.document);
  const [panel, setPanel] = useState<"revisions" | "references" | null>(
    revisionRequest ? "revisions" : null,
  );
  useEffect(() => {
    if (revisionRequest) setPanel("revisions");
  }, [revisionRequest]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [source, setSource] = useState<{
    node: JSONContent;
    chapterId: string;
  }>();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [hideResolved, setHideResolved] = useState(false);
  useEffect(() => setReviewOpen(Boolean(reviewRequest)), [reviewRequest]);
  const target = snapshot.source.kind === "submission" && onReview ? {
    sessionId: snapshot.source.session.sessionId,
    documentId: snapshot.source.documentId,
    submissionId: snapshot.source.submissionId,
  } : undefined;
  const props = { documentId: target?.documentId ?? "", submissionId: target?.submissionId ?? "", onAccessDenied };
  const review = useAdvisorReview({ ...props, enabled: !!target });
  const form = useGuidanceRevisions(target, onAccessDenied);
  const status = review.state?.submission.status;
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current && status && previous.current !== status) void form.refresh();
    previous.current = status;
  }, [status]);
  const marks = useReviewMarks(frameRef, snapshot, !!target && !loading && !error, form.state?.items,
    Boolean(status === "on_review" && form.state?.canCreate && form.state.supportsRange && !form.busy && !form.pending),
    hideResolved);
  const controls = <ReviewControls {...props} showTitle={false} review={review}
    suggestions={[...new Set(form.state?.items.map(item => item.anchor.chapterId))]}
    unsentInstruction={Boolean(form.draft.instruction.trim())}
    blockComplete={!!form.pending || form.busy} />;
  const focusPanel = (id?: string) => {
    marks.close();
    setPanel("revisions");
    requestAnimationFrame(() => {
      const element = document.querySelector<HTMLElement>(id
        ? '[data-revision-id="' + CSS.escape(id) + '"]' : "[data-revision-instruction]");
      element?.focus();
      element?.scrollIntoView({ block: "center" });
    });
  };
  const showSource = (anchor: RevisionAnchor) => {
    if (marks.jump(anchor)) return;
    const node = resolveRevisionAnchor(snapshot, anchor);
    if (!node) {
      toast.info(t("mentoring.source_stale"));
      return;
    }
    setSource({ node, chapterId: anchor.chapterId });
  };
  const showUsage = (location: UsageLocation) => {
    let nodes = snapshot.chapters.find(
      (chapter) => chapter.id === location.chapterId,
    )?.content;
    let node: JSONContent | undefined;
    for (const index of location.path) {
      node = nodes?.[index];
      nodes = node?.content;
    }
    if (node) setSource({ node, chapterId: location.chapterId });
  };

  const accessDenied = useRef(onAccessDenied);
  accessDenied.current = onAccessDenied;
  const [updateAvailable, setUpdateAvailable] = useState(false);
  useEffect(() => {
    const api = useIPC("hightex").hightex;
    const target = location.origin === "null" ? "*" : location.origin;
    let active = true;
    let started = false;
    let format: CategoryPackageIdentity | undefined;
    const release = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      if (started) void api.submission.releasePreview(frameKey).catch(console.error);
    };
    const fail = (failure: SnapshotPreviewFailure = { error: "preview_failed" }) => {
      if (!active) return;
      release();
      setLoading(false);
      setError(previewMessage(failure));
      if (accessError(failure.error)) accessDenied.current?.(failure.error);
      if (failure.diagnostic) {
        const report = new ShouldReport(failure.diagnostic);
        toast.error(report.message, { description: report.description, action: report.action });
      }
    };
    const checkUpdate = async () => {
      if (!active || !format) return;
      const pending = await api.pendingCategoryFormat?.(format.categoryId, format);
      if (active) setUpdateAvailable(Boolean(pending));
    };
    const initialize = async () => {
      started = true;
      const response = await api.submission.preview(frameKey, {
        file: snapshot.originalFile(), source: snapshot.source, documentId: snapshot.document.id,
      });
      if (!active) return;
      if ("error" in response) return fail(response);
      format = response.format;
      setFormatVersion(format?.resourceVersion);
      void checkUpdate().catch(console.error);
      frameRef.current?.contentWindow?.postMessage({
        type: "snapshot:preview:init", request: frameKey, snapshot: response.snapshot,
      }, target);
    };
    const listener = (event: MessageEvent) => {
      if (!active || event.source !== frameRef.current?.contentWindow ||
          event.origin !== location.origin || event.data?.request !== frameKey) return;
      switch (event.data.type) {
        case "snapshot:preview:ready":
          if (!started) void initialize().catch(cause => fail({
            error: "preview_failed",
            diagnostic: paginationReport(cause, "Submission preview IPC")?.description,
          }));
          break;
        case "snapshot:preview:error":
          fail({ error: "preview_failed", diagnostic: event.data.diagnostic });
          break;
        case "snapshot:preview:rendered":
          if (!started) return;
          clearTimeout(timer);
          setLoading(false);
          break;
      }
    };
    const timer = setTimeout(() => fail(), 120000);
    window.addEventListener("message", listener);
    const unsubscribe = api.onCategoriesChanged?.(() => void checkUpdate().catch(console.error));
    return () => {
      release();
      unsubscribe?.();
      window.removeEventListener("message", listener);
    };
  }, [snapshot, frameKey]);

  const reload = () => {
    setError(undefined);
    setFormatVersion(undefined);
    setUpdateAvailable(false);
    setLoading(true);
    setFrameKey(crypto.randomUUID());
  };
  const download = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const name =
        snapshot.source.kind === "submission"
          ? `submission-${snapshot.source.submissionId}.hightex`
          : "document.hightex";
      await useIPC("ipcRenderer").ipcRenderer.invoke(
        "hightex:export",
        snapshot.originalFile(),
        name,
        { showDialog: true },
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const exportPDF = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await useIPC("hightex").hightex.submission.pdf(frameKey);
      if (result && "error" in result) {
        if (accessError(result.error)) {
          setError(previewMessage(result));
          accessDenied.current?.(result.error);
        } else toast.error(previewMessage(result));
      }
    } catch (cause) {
      const report = paginationReport(cause, "Submission PDF");
      if (report) throw report;
      toast.error(t("submission_review.errors.pdf_failed"));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <main className="flex flex-col gap-4 h-[calc(100vh-6rem)] min-h-100">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <Button
            size="sm"
            variant="ghost"
            className="-ml-2 text-muted-foreground"
            onClick={onBack}
          >
            <ArrowLeft className="size-4" />
            {t("submission_review.back")}
          </Button>
          <h1 className="mt-1 line-clamp-2 text-lg leading-tight font-semibold tracking-tight sm:text-xl">
            <ParsedItalic
              text={snapshot.document.title || t("common.untitled_document")}
            />
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {snapshot.source.kind === "submission"
              ? t("submission_review.snapshot_label", {
                  id: snapshot.source.submissionId,
                })
              : t("submission_review.local_label")}
          </p>
          {formatVersion && !error && <p className="text-xs text-muted-foreground">
            {snapshot.document.categoryFormat && snapshot.document.categoryFormat.resourceVersion !== formatVersion
              ? t("submission_review.preview_format_changed", {
                  original: snapshot.document.categoryFormat.resourceVersion,
                  version: formatVersion,
                })
              : t("submission_review.preview_format_version", { version: formatVersion })}
          </p>}
          {updateAvailable && !error && (
            <Button size="sm" variant="link" className="-ml-2" disabled={saving || loading} onClick={reload}>
              {t("submission_review.reload_format")}
            </Button>
          )}
        </div>
        <div className="workspace-actions flex min-w-0 flex-wrap items-center gap-2">
          <Badge variant="secondary">
            <LockKeyhole className="size-3" />
            {t("submission_review.read_only")}
          </Badge>
          {snapshot.source.kind === "submission" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCompareOpen(true)}
            >
              {t("mentoring.compare")}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={saving || loading || Boolean(error)}
            onClick={() => void exportPDF()}
          >
            <FileDown className="size-4" />
            {t("submission_review.export_pdf")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={saving}
            onClick={download}
          >
            <Download className="size-4" />
            {t("submission_review.download")}
          </Button>
        </div>
      </header>
      {(error ||
        profile.incomplete ||
        snapshot.unsupportedNodes.length > 0) && (
        <Alert variant={error ? "destructive" : "default"}>
          <AlertDescription>
            {error && <p>{error}</p>}
            {profile.incomplete && (
              <p>{t("submission_review.missing_profile")}</p>
            )}
            {snapshot.unsupportedNodes.length > 0 && (
              <p>{t("submission_review.unsupported_content")}</p>
            )}
          </AlertDescription>
        </Alert>
      )}
      <div className="workspace-review-tools flex w-full flex-wrap items-center gap-2 rounded-lg bg-(--workspace-soft) p-2">
        {snapshot.source.kind === "submission" && onReview && (
          <Button
            size="sm"
            variant="ghost"
            className="workspace-primary"
            data-submission-review-open
            onClick={() => setReviewOpen(true)}
          >
            <MessageSquareText className="size-4" />
            {t("submission_student.review_result")}
          </Button>
        )}
        {target && review.state && status === "reviewed" &&
          review.state.submission.ownerId === review.state.session.accountId && (
            <RevisionWork state={review.state} snapshot={snapshot} />
          )}
        {target && (
          <Button
            size="sm"
            aria-pressed={panel === "revisions"}
            variant={panel === "revisions" ? "secondary" : "ghost"}
            onClick={() => setPanel(panel === "revisions" ? null : "revisions")}
          >
            {t("guidance_card.feedback")}
          </Button>
        )}
        <Button
          size="sm"
          aria-pressed={panel === "references"}
          variant={panel === "references" ? "secondary" : "ghost"}
          onClick={() => setPanel(panel === "references" ? null : "references")}
        >
          {t("citation.title")}
        </Button>
        <div className="flex items-center gap-2 min-w-35 text-xs">
          <Eye className="w-4 h-4 opacity-60 shrink-0" />
          {t("submission_review.full_document")}
        </div>
        <div className="flex items-center gap-2 flex-1 min-w-40 max-w-60 rounded-md px-3 py-1 h-8 bg-background">
          <ZoomIn className="w-4 h-4 opacity-60 shrink-0" />
          <span className="text-xs text-muted-foreground select-none w-8 text-right">
            {zoom}%
          </span>
          <Slider
            value={[zoom]}
            min={10}
            max={100}
            step={5}
            onValueChange={(values) => setZoom(values[0])}
            className="flex-1 cursor-pointer"
          />
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <Button
            size="sm"
            variant="outline"
            className="h-8 w-8 p-0"
            disabled={saving}
            onClick={reload}
            aria-label={t("submission_review.refresh")}
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
          <div className="flex items-center gap-2 rounded-md px-3 py-1 h-8 bg-background">
            <Layout className="w-4 h-4 opacity-60" />
            <span className="text-xs text-muted-foreground select-none">
              {t("submission_review.layout")}
            </span>
            <Switch
              aria-label={t("submission_review.layout")}
              checked={layoutIndicator}
              onCheckedChange={setLayoutIndicator}
            />
          </div>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <PreviewFrame
          src={`/submission/print/${encodeURIComponent(snapshot.document.id)}?request=${frameKey}`}
          frameKey={frameKey}
          frameRef={frameRef}
          zoom={zoom}
          layoutIndicator={layoutIndicator}
          loading={loading}
          onError={() => {
            setError(t("submission_review.errors.preview_failed"));
            setLoading(false);
          }}
        />
        {panel && (
          <aside
            aria-label={t(
              panel === "references" ? "citation.title" : "mentoring.revisions",
            )}
            className="workspace-surface has-scrollbar max-h-[50vh] shrink-0 overflow-y-auto p-4 lg:max-h-none lg:w-[clamp(18rem,30%,24rem)]"
          >
            {panel === "revisions" ? (
              <div className="space-y-4">
                {!reviewOpen && controls}
                <label className="flex items-center gap-2 text-xs">
                  <Switch checked={hideResolved} onCheckedChange={setHideResolved} />
                  {t("guidance_card.hide")}
                </label>
                <RevisionList form={form} snapshot={status === "on_review" ? snapshot : undefined}
                  onSource={showSource} hideResolved={hideResolved} />
              </div>
            ) : (
              <SnapshotReferenceList
                snapshot={snapshot}
                onNavigate={showUsage}
              />
            )}
          </aside>
        )}
      </div>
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
            {controls}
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
      {marks.popup && <ReviewMarkPopup popup={marks.popup} close={marks.close} open={focusPanel}
        select={anchor => {
          form.edit({ selected: "", selection: anchor });
          focusPanel();
        }} />}
      <SubmissionComparisonDialog
        snapshot={snapshot}
        open={compareOpen}
        onOpenChange={setCompareOpen}
      />
      <RevisionSourceDialog
        snapshot={snapshot}
        node={source?.node}
        chapterId={source?.chapterId}
        onClose={() => setSource(undefined)}
      />
    </main>
  );
};
