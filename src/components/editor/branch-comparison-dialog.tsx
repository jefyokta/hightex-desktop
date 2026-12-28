import { useEffect, useState } from "react";
import type { DocumentComparison } from "@/editor/storage/document-comparison";
import { openDocumentComparison } from "@/editor/storage/comparison-session";
import { DocumentComparisonDialog } from "./document-comparison-dialog";
import { t } from "@/utils/lang";
import { useDocumentEditorOpen } from "@/hooks/use-document-editor-open";
import { editorWindows } from "@/workspaces/editor/windows";
import { mergeDocumentBranch } from "@/editor/storage/document-branches";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function BranchComparisonDialog({
  open,
  onOpenChange,
  branchId,
  allowMerge = true,
  onMerged,
  onResume,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  branchId?: string;
  allowMerge?: boolean;
  onMerged?(): void;
  onResume?(): void;
}) {
  const [comparison, setComparison] = useState<DocumentComparison>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [stale, setStale] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState("");
  const { editorOpen } = useDocumentEditorOpen(open && allowMerge ? comparison?.main.id : undefined);
  useEffect(() => {
    setComparison(undefined);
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
        if (alive) setStale(true);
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
  const branchName =
    comparison?.branch.branchName || t("editor.branches.branch");
  const merge = async () => {
    if (!comparison?.review || stale || !allowMerge || merging ||
        !window.confirm(t("editor.branches.merge_confirm", { name: branchName }))) return;
    setMerging(true);
    setMergeError("");
    try {
      await editorWindows.flush(comparison.branch.id);
      await mergeDocumentBranch(comparison.branch.id, comparison.review);
      toast.success(t("editor.branches.merged", { name: branchName }));
      onOpenChange(false);
      onMerged?.();
    } catch (error) {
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
      onOpenChange={next => { if (!merging) onOpenChange(next); }}
      action={comparison?.branch.parentRevision && allowMerge && comparison.sections.length > 0 && (
        <Button size="sm" className="ml-auto" disabled={stale || editorOpen || merging} onClick={merge}>
          {t("editor.branches.merge_to_main")}
        </Button>
      )}
      controls={<>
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
      beforeLabel={t("editor.branches.main")}
      afterLabel={branchName}
    />
  );
}
