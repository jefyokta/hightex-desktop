import { History, Loader2 } from "lucide-react";
import { useDocumentRecoveries } from "@/hooks/use-document-recoveries";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";
import { Button } from "../ui/button";
import { RecoveryEntry } from "./recovery-entry";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";

export function RecoveryDialog({
  open,
  onOpenChange,
  sourceDocumentId,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  sourceDocumentId?: string;
}) {
  const language = useAppLanguage();
  const viewport = useDialogViewport();
  const recoveries = useDocumentRecoveries(sourceDocumentId, open);
  const { documents, error, busy, loading, retry } = recoveries;
  const formatDate = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const openRecovery = async (id: string) => {
    if (await recoveries.open(id)) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-document-recoveries
        style={viewport}
        className="workspace-dialog flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        <DialogHeader className="shrink-0 gap-2 px-6 pt-5 pr-12">
          <DialogTitle>{t("recovery.title")}</DialogTitle>
          <DialogDescription>{t("recovery.description")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain px-6 py-5">
          {loading ? (
            <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 motion-safe:animate-spin" />
              {t("common.loading")}
            </p>
          ) : error ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
                {error}
              </p>
              <Button size="sm" variant="secondary" onClick={retry}>
                {t("dashboard.retry")}
              </Button>
            </div>
          ) : !documents.length ? (
            <div className="py-10 text-center">
              <History className="mx-auto mb-3 size-7 text-muted-foreground" />
              <p className="font-medium">{t("recovery.empty")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("recovery.empty_description")}
              </p>
            </div>
          ) : (
            documents.map((document) => (
              <RecoveryEntry
                key={document.id}
                document={document}
                formatDate={formatDate}
                busy={busy === document.id}
                disabled={!!busy}
                onOpen={() => void openRecovery(document.id)}
                onSaveCopy={() => void recoveries.saveCopy(document.id)}
                onDelete={() => void recoveries.remove(document.id)}
              />
            ))
          )}
        </div>
        <DialogFooter className="workspace-dialog-actions">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
            {t("recovery.footer")}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
