import { useDocumentEditorOpen } from "@/hooks/use-document-editor-open";
import { useDocumentSettings } from "@/hooks/use-document-settings";
import { editorWindows } from "@/workspaces/editor/windows";
import { useCallback, useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import { GitBranch, GitCompare, GitMerge, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Chapter } from "@/editor/chapter";
import { flushDocumentChanges } from "@/editor/files";
import { Storage } from "@/editor/storage";
import {
  createDocumentBranch,
  listDocumentBranches,
  mergeDocumentBranch,
  branchMergeMode,
  MainChanged,
} from "@/editor/storage/document-branches";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";
import { BranchMergeConfirmation } from "./branch-merge-confirmation";
import { BranchComparisonDialog } from "./branch-comparison-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function BranchManagerDialog({
  open,
  onOpenChange,
  editor,
  chapter,
  reviewWorkspace,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  editor: Editor;
  chapter: Chapter;
  reviewWorkspace?(): boolean;
}) {
  const [branches, setBranches] = useState<HighTexDocument[]>([]);
  const [name, setName] = useState("");
  const [action, setAction] = useState<"open" | "create" | "merge" | "compare" | "remove">();
  const busy = Boolean(action);
  const [pendingMerge, setPendingMerge] = useState<HighTexDocument>();
  const [compareBranchId, setCompareBranchId] = useState<string>();
  const viewport = useDialogViewport();
  const settings = useDocumentSettings();
  const currentBranchId = chapter.getDocumentId();
  const current = branches.find((branch) => branch.id === currentBranchId);
  const mainId = current?.parentId || currentBranchId;
  const isMainEditor = mainId === currentBranchId;
  const { editorOpen, checkEditor } = useDocumentEditorOpen(
    open && !isMainEditor ? mainId : undefined,
  );
  const detailsPending = settings.dirty || settings.saving;
  const mergeBlocked = isMainEditor || editorOpen;

  const refresh = useCallback(async () => {
    try {
      setBranches(await listDocumentBranches(currentBranchId));
    } catch (error) {
      console.error("Could not load document branches", error);
      toast.error(t("editor.branches.load_failed"));
    }
  }, [currentBranchId]);

  useEffect(() => {
    if (open) void refresh();
    else setPendingMerge(undefined);
  }, [open, refresh]);

  const flushCurrent = async () => {
    if (editor.isDestroyed || !editor.isEditable) throw Error("Editor is not ready");
    await flushDocumentChanges(chapter.getDocumentId(), editor, chapter);
  };

  const switchTo = async (document: HighTexDocument) => {
    if (document.id === chapter.getDocumentId()) return;
    setAction("open");
    try {
      await flushCurrent();
      onOpenChange(false);
      await editorWindows.open(document.id, document.file);
    } catch (error) {
      console.error("Could not switch document branch", error);
      toast.error(t("editor.branches.switch_failed"));
    } finally {
      setAction(undefined);
    }
  };

  const create = async (openBranch: boolean) => {
    if (!current || !isMainEditor || detailsPending || busy) return;
    setAction("create");
    try {
      await flushCurrent();
      const branch = await createDocumentBranch(chapter.getDocumentId(), name);
      setName("");
      await refresh();
      toast.success(t("editor.branches.created", { name: branch.branchName }));
      if (openBranch) {
        try {
          await editorWindows.open(branch.id, branch.file);
          onOpenChange(false);
        } catch (error) {
          console.error("Branch created but could not open its editor", error);
          toast.error(t("editor.branches.switch_failed"));
        }
      }
    } catch (error) {
      console.error("Could not create document branch", error);
      if (error instanceof ShouldNotified)
        toast.warning(error.message, { description: error.description });
      else toast.error(t("editor.branches.create_failed"));
    } finally {
      setAction(undefined);
    }
  };

  const merge = async (branch: HighTexDocument, confirmed = false) => {
    if (!current || busy || mergeBlocked || detailsPending) return;
    setAction("merge");
    try {
      if (await checkEditor(mainId)) return;
      if (!confirmed) {
        const main = branches.find(item => item.id === mainId);
        if (main && branch.parentRevision && await branchMergeMode(main, branch) !== "merge") {
          await compare(branch);
          return;
        }
        setPendingMerge(branch);
        return;
      }
      if (branch.id === currentBranchId) await flushCurrent();
      await mergeDocumentBranch(branch.id);
      await refresh();
      toast.success(
        t("editor.branches.merged", {
          name: branch.branchName || branch.title,
        }),
      );
    } catch (error) {
      if (error instanceof MainChanged) {
        await compare(branch);
        return;
      }
      console.error("Could not merge document branch", error);
      if (error instanceof ShouldNotified)
        toast.warning(error.message, { description: error.description });
      else toast.error(t("editor.branches.merge_failed"));
    } finally {
      setAction(undefined);
    }
  };

  const compare = async (branch: HighTexDocument) => {
    if (branch.id === currentBranchId && reviewWorkspace) {
      if (reviewWorkspace()) onOpenChange(false);
      return;
    }
    setAction("compare");
    try {
      await flushCurrent();
      const mainId = branch.parentId;
      await Promise.all(
        [mainId, branch.id]
          .filter((id): id is string => !!id && id !== chapter.getDocumentId())
          .map((id) => editorWindows.flush(id)),
      );
      setCompareBranchId(branch.id);
    } catch (error) {
      console.error("Could not prepare branch comparison", error);
      toast.error(t("editor.branches.compare_failed"));
    } finally {
      setAction(undefined);
    }
  };

  const remove = async (branch: HighTexDocument) => {
    if (branch.id === chapter.getDocumentId()) return;
    if (
      !window.confirm(
        t("editor.branches.delete_confirm", {
          name: branch.branchName || branch.title,
        }),
      )
    )
      return;
    setAction("remove");
    try {
      await Storage.instance.documents.remove(branch.id);
      await refresh();
      toast.success(t("dashboard.version_deleted"));
    } catch (error) {
      console.error("Could not delete document branch", error);
      toast.error(t("dashboard.action_failed"));
    } finally {
      setAction(undefined);
    }
  };

  const currentBranchName = current?.parentId
    ? current.branchName || current.title
    : t("editor.branches.main");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent
        data-tour="branch-manager-dialog"
        className="flex max-h-[85dvh] flex-col gap-0 overflow-y-auto p-0 sm:max-w-xl"
        style={viewport}
        showCloseButton={!busy}
      >
        <DialogHeader className="shrink-0 border-b px-6 py-5 pr-12">
          <DialogTitle>{t("editor.branches.title")}</DialogTitle>
          <DialogDescription>
            {t("editor.branches.description")}
          </DialogDescription>
          <p className="break-words pt-2 text-sm [overflow-wrap:anywhere]">
            {t("editor.branches.current_branch")}:{" "}
            <strong>{current ? currentBranchName : t("common.loading")}</strong>
          </p>
        </DialogHeader>
        {detailsPending && (
          <div data-version-details className="mx-5 mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-muted p-3">
            <p className="min-w-40 flex-1 text-sm">{t("editor.branches.pending_details")}</p>
            <Button
              size="sm"
              disabled={busy || settings.saving}
              onClick={() => void settings.save()}
            >
              {t("editor.expandable.setting.apply_details")}
            </Button>
          </div>
        )}
        {current && isMainEditor && (
          <div className="shrink-0 space-y-3 border-b p-5">
            <Input
              maxLength={64}
              value={name}
              aria-label={t("editor.branches.name_placeholder")}
              placeholder={t("editor.branches.name_placeholder")}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !busy && !detailsPending && name.trim()) {
                  event.preventDefault();
                  void create(false);
                }
              }}
              disabled={busy}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                data-tour="branch-create"
                variant="outline"
                onClick={() => void create(false)}
                disabled={busy || detailsPending || !name.trim()}
              >
                {action === "create"
                  ? t("editor.branches.creating")
                  : t("editor.branches.create")}
              </Button>
              <Button
                data-tour="branch-create-open"
                onClick={() => void create(true)}
                disabled={busy || detailsPending || !name.trim()}
              >
                {t("editor.branches.create_and_open")}
              </Button>
            </div>
          </div>
        )}
        {current && (!isMainEditor || branches.length > 1) && (
          <div className="space-y-1 px-5 pt-4 text-sm text-muted-foreground" role="status">
            {!isMainEditor && <p>{t("editor.branches.fork_from_main_description")}</p>}
            {mergeBlocked && (
              <p data-merge-blocked>
                {t(isMainEditor ? "editor.branches.merge_from_version" : "editor.branches.close_main_description")}
              </p>
            )}
          </div>
        )}
        <div className="min-h-24 flex-1 space-y-2 overflow-y-auto p-5">
          {branches.map((branch) => {
            const isCurrent = branch.id === currentBranchId;
            const isMain = !branch.parentId;
            const branchName = isMain
              ? t("editor.branches.main")
              : branch.branchName || branch.title;
            return (
              <div
                key={branch.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border p-3"
              >
                <GitBranch className="size-4 text-muted-foreground" />
                <div className="min-w-20 flex-1">
                  <p className="break-words font-medium [overflow-wrap:anywhere]">{branchName}</p>
                  {branch.agentWorkspace && <p className="text-xs text-muted-foreground">{t("writing.workspace")}</p>}
                  {isCurrent && (
                    <p className="text-xs text-muted-foreground">
                      {t("editor.branches.current")}
                    </p>
                  )}
                </div>
                {!isCurrent && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void switchTo(branch)}
                  >
                    {t("editor.branches.switch")}
                  </Button>
                )}
                {!isMain && (
                  <>
                    <Button
                      data-tour="branch-compare-action"
                      variant="ghost"
                      size="icon-sm"
                      title={t("editor.branches.compare")}
                      aria-label={t("editor.branches.compare")}
                      disabled={busy}
                      onClick={() => void compare(branch)}
                    >
                      <GitCompare />
                    </Button>
                    <Button
                      variant="ghost"
                      size={isCurrent ? "sm" : "icon-sm"}
                      data-merge-version
                      data-active-version={isCurrent || undefined}
                      title={t(branch.parentRevision ? "editor.branches.merge_to_main" : "editor.branches.merge_unavailable")}
                      aria-label={t("editor.branches.merge_to_main")}
                      disabled={busy || mergeBlocked || detailsPending || !current || !branch.parentRevision || (!!branch.agentWorkspace && !isCurrent)}
                      onClick={() => void (branch.agentWorkspace || (isCurrent && reviewWorkspace) ? compare(branch) : merge(branch))}
                    >
                      <GitMerge />
                      {isCurrent && t("editor.branches.merge")}
                    </Button>
                    {!isCurrent && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title={t("editor.branches.delete")}
                        aria-label={t("editor.branches.delete")}
                        disabled={busy}
                        onClick={() => void remove(branch)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
      {pendingMerge && (
        <BranchMergeConfirmation
          open={open && !mergeBlocked && !detailsPending}
          branchName={pendingMerge.branchName || pendingMerge.title}
          onCancel={() => setPendingMerge(undefined)}
          onConfirm={() => {
            setPendingMerge(undefined);
            void merge(pendingMerge, true);
          }}
        />
      )}
      <BranchComparisonDialog
        open={!!compareBranchId}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setCompareBranchId(undefined);
        }}
        branchId={compareBranchId}
        allowMerge={compareBranchId === currentBranchId && !detailsPending}
        onMerged={() => void refresh()}
      />
    </Dialog>
  );
}
