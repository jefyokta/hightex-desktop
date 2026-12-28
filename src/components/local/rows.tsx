import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import {
  ArrowUpRight,
  Download,
  FileText,
  GitBranch,
  GitCompareArrows,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { matchesVersionName } from "@/utils/document-list";
import { ParsedItalic } from "@/utils/parse-italic";
import { useDocumentPDF } from "@/hooks/use-document-pdf";
import { PDFRequestStatus } from "@/components/editor/pdf-request-status";

export const Row = ({
  doc,
  query = "",
  branches,
  categories,
  selectMode,
  selected,
  disabled,
  onSelect,
  onEdit,
  onDelete,
  onExport,
  onCompareSubmission,
}: {
  doc: HighTexDocument;
  query?: string;
  branches: HighTexDocument[];
  categories: CategoryFormatSummary[];
  selectMode: boolean;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: (id: string) => Promise<void>;
  onExport: (id: string) => Promise<boolean>;
  onCompareSubmission?: () => void;
}) => {
  const language = useAppLanguage();
  const [actionBusy, setBusy] = useState(false);
  const pdfRequest = useDocumentPDF(doc.id);
  const busy = actionBusy || pdfRequest.busy;
  const [branchesOpen, setBranchesOpen] = useState(false);
  const pending = useRef(false);
  const run = async (action: () => Promise<unknown>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await action();
    } catch {
      toast.error(t("dashboard.action_failed"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const category = categories.find(
    (item) => String(item.id) === String(doc.category),
  );
  const categoryLabel = category
    ? [
        category.name,
        category.variant &&
        category.name !== t(`common.${category.variant}`)
          ? t(`common.${category.variant}`)
          : undefined,
      ]
        .filter(Boolean)
        .join(" · ")
    : t("dashboard.unavailable_category");
  const matches = branches.filter((branch) => matchesVersionName(branch, query));
  const openBranch = (branch: HighTexDocument) => {
    setBranchesOpen(false);
    void run(() => useIPC("editor").editor.open(branch.id, branch.file));
  };
  const date = doc.updatedAt ? new Date(doc.updatedAt) : undefined;
  const updatedAt =
    date && Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-US", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(date)
      : t("workspace.no_activity");

  return (
    <>
      <article
        data-document-id={doc.id}
        data-selected={selectMode && selected}
        className="workspace-document workspace-list-row group relative flex min-h-[60px] items-center gap-3 rounded-lg px-3 py-2.5"
      >
        {selectMode ? (
          <Checkbox
            className="relative z-10 shrink-0"
            checked={selected}
            disabled={disabled}
            onCheckedChange={onSelect}
            aria-label={t("dashboard.select_document", { title: doc.title })}
          />
        ) : (
          <span
            className="workspace-row-art grid"
            aria-hidden="true"
          >
            <FileText className="size-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() =>
              selectMode
                ? onSelect()
                : void run(() => useIPC("editor").editor.open(doc.id, doc.file))
            }
            data-tour="document-open"
            title={doc.title}
            className="workspace-document-title line-clamp-2 min-w-0 max-w-full text-left [overflow-wrap:anywhere] text-sm font-semibold leading-relaxed transition-colors outline-none focus-visible:underline disabled:opacity-60"
          >
            <ParsedItalic text={doc.title || t("common.untitled_document")} />
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            <span>{categoryLabel}</span>
            <span className="workspace-document-date tabular-nums">
              {date ? t("dashboard.updated", { date: updatedAt }) : updatedAt}
            </span>
            {selectMode && branches.length > 0 && (
              <span>{t("dashboard.versions_count", { count: branches.length })}</span>
            )}
            {!selectMode && branches.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy || disabled}
                aria-haspopup="dialog"
                aria-label={t("dashboard.versions_count", {
                  count: branches.length,
                })}
                className="relative -my-1 h-6 min-h-0 gap-1 rounded-md px-1.5 text-xs font-normal text-muted-foreground"
                onClick={() => setBranchesOpen(true)}
              >
                <GitBranch className="size-3.5" />
                {t("dashboard.versions_count", { count: branches.length })}
              </Button>
            )}
          </div>
          {matches.map((branch) => (
            <div key={branch.id} className="mt-1 text-xs wrap-anywhere">
              {selectMode ? (
                t("dashboard.matching_version", { name: branch.branchName })
              ) : (
                <button
                  type="button"
                  className="relative text-left font-medium underline underline-offset-2"
                  disabled={disabled || busy}
                  onClick={() => openBranch(branch)}
                >
                  {t("dashboard.open_version", { name: branch.branchName })}
                </button>
              )}
            </div>
          ))}
        </div>
        {!selectMode && (
          <div className="relative flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              variant="secondary"
              size="icon-sm"
              className="workspace-row-play rounded-full"
              disabled={busy || disabled}
              aria-label={t("dashboard.open_document", { title: doc.title })}
              title={t("dashboard.open")}
              onClick={() =>
                void run(() => useIPC("editor").editor.open(doc.id, doc.file))
              }
            >
              {busy ? (
                <Loader2 className="size-4 motion-safe:animate-spin" />
              ) : (
                <ArrowUpRight className="size-4" />
              )}
            </Button>
            {/* Export freezes document styles; this menu must not inject a modal
                scroll-lock stylesheet while its action starts the capture. */}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  className="rounded-full"
                  disabled={busy || disabled}
                  data-tour="document-actions"
                  ref={pdfRequest.exportButton}
                  aria-label={t("dashboard.document_actions", {
                    title: doc.title,
                  })}
                >
                  <MoreHorizontal className="size-4 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {onCompareSubmission && (
                  <DropdownMenuItem onSelect={onCompareSubmission}>
                    <GitCompareArrows />
                    {t("mentoring.changes_since_submission")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil />
                  {t("dashboard.edit_document")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => void run(() => onExport(doc.id))}
                >
                  <Download />
                  {t("dashboard.export_hightex")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void pdfRequest.prepare("export")}
                >
                  <FileText />
                  {t("dashboard.export_pdf")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    void pdfRequest.prepare("export", { watermark: true })
                  }
                >
                  <FileText />
                  {t("dashboard.export_watermark")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => void run(() => onDelete(doc.id))}
                >
                  <Trash2 />
                  {t("dashboard.delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </article>
      <PDFRequestStatus request={pdfRequest} />
      <Dialog open={branchesOpen} onOpenChange={setBranchesOpen}>
        <DialogContent className="workspace-dialog flex flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 gap-2 px-6 pt-5 pr-12">
            <DialogTitle className="line-clamp-2 leading-snug [overflow-wrap:anywhere]" title={doc.title}>
              {t("dashboard.versions_dialog_title", { title: doc.title })}
            </DialogTitle>
            <DialogDescription>
              {t("dashboard.versions_dialog_description")}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 max-h-[55dvh] space-y-2 overflow-y-auto overscroll-contain px-6 py-5">
            {!branches.length && (
              <p role="status" className="text-sm text-muted-foreground">
                {t("dashboard.versions_empty")}
              </p>
            )}
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="flex items-center gap-3 rounded-lg bg-muted p-3"
              >
                <GitBranch className="size-4 shrink-0 text-muted-foreground" />
                <p className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">
                  {branch.branchName || branch.title}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy || disabled}
                  onClick={() => openBranch(branch)}
                >
                  {t("dashboard.open")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  disabled={busy || disabled}
                  aria-label={t("dashboard.delete_branch", {
                    name: branch.branchName || branch.title,
                  })}
                  onClick={() => void run(() => onDelete(branch.id))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
