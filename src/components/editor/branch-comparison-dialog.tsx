import { useEffect, useState } from "react";
import type { DocumentComparison } from "@/editor/storage/document-comparison";
import { openDocumentComparison } from "@/editor/storage/comparison-session";
import { DocumentComparisonDialog } from "./document-comparison-dialog";
import { t } from "@/utils/lang";
import { useDocumentEditorOpen } from "@/hooks/use-document-editor-open";
import { editorWindows } from "@/workspaces/editor/windows";
import { branchMergeMode, MainChanged, mergeDocumentBranch } from "@/editor/storage/document-branches";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { Button } from "@/components/ui/button";
import { BranchMergeConfirmation } from "./branch-merge-confirmation";
import { AlertTriangle, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

export function BranchComparisonDialog({
  open,
  onOpenChange,
  branchId,
  allowMerge = true,
  onMerged,
  onResume,
  onReturnToEditor,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  branchId?: string;
  allowMerge?: boolean;
  onMerged?(): void;
  onResume?(): void;
  onReturnToEditor?(): void;
}) {
  const [comparison, setComparison] = useState<DocumentComparison>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [stale, setStale] = useState(false);
  const [mode, setMode] = useState<Awaited<ReturnType<typeof branchMergeMode>> | "failed">();
  const [confirming, setConfirming] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState("");
  const { editorOpen } = useDocumentEditorOpen(open && allowMerge ? comparison?.main.id : undefined);
  useEffect(() => {
    setComparison(undefined);
    setMode(undefined);
    setConfirming(false);
    setStale(false);
    setMergeError("");
    if (!open || !branchId) return;
    let alive = true;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    void openDocumentComparison(
      branchId,
      () => {
        if (alive) {
          setStale(true);
          setConfirming(false);
        }
      },
      controller.signal,
    )
      .then(({ comparison }) => {
        if (alive) setComparison(comparison);
      })
      .catch((error) => {
        if (alive) {
          console.error("Could not compare branch with main", error);
          setFailed(true);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [open, branchId, retry]);
  const eligible = !!(open && comparison?.branch.parentRevision && comparison.sections.length && allowMerge);
  useEffect(() => {
    if (!eligible || !comparison || stale) return;
    let active = true;
    void branchMergeMode(comparison.main, comparison.branch).then(
      result => { if (active) setMode(result); },
      error => {
        if (!active) return;
        console.error("Could not check the main version", error);
        setMode("failed");
      },
    );
    return () => { active = false; };
  }, [eligible, comparison, stale]);
  const overwrite = mode === "overwrite";
  const disabled = !eligible || stale || editorOpen || merging;
  useEffect(() => { if (disabled) setConfirming(false); }, [disabled]);
  const branchName =
    comparison?.branch.branchName || t("editor.branches.branch");
  const merge = async () => {
    if (!comparison?.review || disabled || (mode !== "merge" && mode !== "overwrite")) return;
    setConfirming(false);
    setMerging(true);
    setMergeError("");
    try {
      await editorWindows.flush(comparison.branch.id);
      await mergeDocumentBranch(comparison.branch.id, comparison.review, mode);
      toast.success(t(overwrite ? "editor.branches.overwrite_success" : "editor.branches.merged", { name: branchName }));
      onOpenChange(false);
      onMerged?.();
    } catch (error) {
      if (error instanceof MainChanged) setStale(true);
      setMergeError(error instanceof ShouldNotified ? error.description : t("editor.branches.merge_failed"));
      if (!(error instanceof ShouldNotified)) console.error("Could not merge reviewed version", error);
    } finally {
      setMerging(false);
    }
  };
  return (
    <DocumentComparisonDialog
      key={`${branchId}:${retry}`}
      open={open}
      onReturnToEditor={merging || confirming ? undefined : onReturnToEditor}
      onOpenChange={next => { if (!merging) onOpenChange(next); }}
      action={eligible && (mode === "merge" || overwrite) && (
        <Button size="sm" className="ml-auto" variant={overwrite ? "destructive" : "default"}
          data-branch-action={mode} disabled={disabled} onClick={() => setConfirming(true)}>
          {merging && <LoaderCircle className="animate-spin" />}
          {t(overwrite ? "editor.branches.overwrite" : "editor.branches.merge_to_main")}
        </Button>
      )}
      controls={<>
        <BranchMergeConfirmation
          open={confirming && !disabled}
          branchName={branchName}
          overwrite={overwrite}
          onCancel={() => setConfirming(false)}
          onConfirm={merge}
        />
        {eligible && !stale && !editorOpen && !mergeError && (
          mode === "failed" ? (
            <div role="alert" className="flex items-center gap-2 border-b px-4 py-2 text-xs">
              {t("editor.branches.merge_failed")}
              <Button size="xs" variant="outline" onClick={() => setRetry(value => value + 1)}>{t("forms.retry")}</Button>
            </div>
          ) : mode !== "merge" && (
            <div role="status" className="flex shrink-0 items-center gap-2 border-b bg-muted/50 px-4 py-2 text-xs">
              {mode && <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />}
              <span className="break-words">{overwrite
                ? t("editor.branches.overwrite_notice", { name: branchName })
                : t(mode ? "editor.branches.format_mismatch" : "editor.branches.checking_main")}</span>
            </div>
          )
        )}
        {!allowMerge && comparison?.branch.parentRevision && comparison.sections.length > 0 && !onResume && (
          <p className="border-b px-4 py-2 text-xs text-muted-foreground">
            {t("editor.branches.review_main", { name: branchName })}
          </p>
        )}
        {onResume && <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs">
          <span>{t("writing.paused")}</span>
          <Button size="sm" variant="outline" disabled={merging} onClick={onResume}>{t("writing.resume")}</Button>
        </div>}
        {mergeError ? (
          <p role="alert" className="border-b px-4 py-2 text-xs">{mergeError}</p>
        ) : editorOpen && allowMerge && comparison?.branch.parentRevision && (
          <p className="border-b px-4 py-2 text-xs">{t("editor.branches.close_main_description")}</p>
        )}
      </>}
      comparison={comparison}
      loading={loading}
      failed={failed}
      stale={stale}
      onRetry={() => setRetry((value) => value + 1)}
      title={
        comparison
          ? t("editor.branches.compare_title", { name: branchName })
          : t("editor.branches.compare")
      }
      replacing={eligible && overwrite}
      beforeLabel={t("editor.branches.main")}
      afterLabel={branchName}
    />
  );
}
