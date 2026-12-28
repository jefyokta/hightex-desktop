import { t } from "@/utils/lang";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function BranchMergeConfirmation({
  open, branchName, overwrite = false, onCancel, onConfirm,
}: {
  open: boolean;
  branchName: string;
  overwrite?: boolean;
  onCancel(): void;
  onConfirm(): void;
}) {
  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onCancel(); }}>
      <DialogContent data-branch-confirm showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="break-words">
            {overwrite ? t("editor.branches.overwrite_title", { name: branchName }) : t("editor.branches.merge_to_main")}
          </DialogTitle>
          <DialogDescription className="break-words">
            {t(overwrite ? "editor.branches.overwrite_description" : "editor.branches.merge_confirm", { name: branchName })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" data-branch-cancel onClick={onCancel}>{t("common.cancel")}</Button>
          <Button variant={overwrite ? "destructive" : "default"} data-branch-apply onClick={onConfirm}>
            {t(overwrite ? "editor.branches.overwrite" : "editor.branches.merge")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
