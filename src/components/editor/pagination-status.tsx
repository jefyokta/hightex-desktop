import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { paginationKey } from "@/editor/pagination";
import { ChapterContentError } from "@/exception/chapter-content-error";
import { DocumentPresentationError } from "@/exception/document-presentation-error";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  PaginationDiagnostics,
  PaginationSourceAction,
} from "./pagination-diagnostics";
import { PaginationFeedback } from "./pagination-feedback";
import type { PaginationDiagnostic } from "@/types/pagination/diagnostic";
import { useScannerNavigation } from "@/hooks/use-scanner-navigation";
import "@/css/document-notifications.css";
import { toast } from "sonner";

/** Background layout stays in the toolbar; diagnostics open only on demand. */
export function PaginationStatus({ editor }: { editor: Editor | null }) {
  useAppLanguage();
  const navigate = useScannerNavigation(editor ?? undefined);
  const [details, setDetails] = useState(false);
  const notified = useRef("");
  const state = useEditorState({
    editor,
    selector: ({ editor }) => {
      const state = editor && paginationKey.getState(editor.state);
      return {
        enabled: state?.enabled ?? false,
        pending: state?.pending ?? false,
        error: state?.error,
        failed: state?.layout.error && !state.pending,
        diagnostic: state?.diagnostic,
        numbering: state?.numbering,
        documentNumbering: state?.options.documentNumbering !== false,
        issues: state?.result?.issues,
      };
    },
  });
  const diagnostics = useMemo(
    () => [
      ...(state?.issues ?? []).map((issue) => {
        const warning = new ChapterContentError([issue]);
        return {
          message: warning.message,
          code: warning.code,
          level: warning.level,
          source: issue.source,
        };
      }),
      ...[state?.diagnostic, state?.numbering?.diagnostic].filter(
        (issue): issue is PaginationDiagnostic => !!issue,
      ),
    ],
    [state?.issues, state?.diagnostic, state?.numbering?.diagnostic],
  );
  const failed = Boolean(state?.failed || state?.numbering?.error);
  const working = Boolean(
    state?.pending ||
    (state?.documentNumbering && (!state.numbering || state.numbering.pending)),
  );
  useEffect(() => {
    if (!state?.enabled) return;
    // Unexpected failures are already emitted as ShouldReport by their layout owner.
    const expected = diagnostics.filter((issue) => issue.level === "warning");
    const key = JSON.stringify(expected);
    if (!expected.length) {
      notified.current = "";
      return;
    }
    if (notified.current === key) return;
    notified.current = key;
    const notice = new DocumentPresentationError(
      expected[0].message,
      <>
        {expected[0].source && (
          <PaginationSourceAction issue={expected[0]} navigate={navigate} />
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            toast.dismiss("document-layout-notice");
            setDetails(true);
          }}
        >
          {t("editor.pagination.pdf_error_details")}
        </Button>
      </>,
    );
    notice.setId("document-layout-notice");
    window.dispatchEvent(new ErrorEvent("error", { error: notice }));
  }, [state?.enabled, diagnostics]);
  if (!state?.enabled || (!working && !failed && !diagnostics.length))
    return null;
  const title = t(state.failed
    ? "editor.pagination.layout_unavailable"
    : "editor.pagination.pdf_needs_attention");
  const label = failed || diagnostics.length
    ? title
    : t(state.pending ? "editor.pagination.updating" : "editor.pagination.numbering_updating");
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-pagination-status
            data-ui-tone={failed ? "danger" : diagnostics.length ? "warning" : "info"}
            data-editor-layout-status={
              failed ? "error" : working ? "working" : "warning"
            }
            aria-label={label}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground"
            onClick={() => {
              if (failed || diagnostics.length) setDetails(true);
            }}
          >
            {failed || diagnostics.length ? (
              <AlertCircle className="size-3.5" />
            ) : (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            )}
            <span role="status" className="sr-only">
              {label}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">{label}</TooltipContent>
      </Tooltip>
      <Dialog open={details} onOpenChange={setDetails}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {t(state.failed
              ? "editor.pagination.layout_retry_description"
              : state.numbering?.error
                ? "editor.pagination.numbering_failed"
                : "editor.pagination.pdf_failed_description")}
          </DialogDescription>
          {diagnostics.length > 0 && (
            <PaginationDiagnostics
              diagnostics={diagnostics}
              editor={editor ?? undefined}
            />
          )}
          {(state.error || state.numbering?.error) && (
            <p className="break-words text-xs text-muted-foreground">
              {state.error || state.numbering?.error}
            </p>
          )}
          {failed && (
            <Button
              variant="outline"
              data-pagination-retry
              onClick={() => {
                editor?.commands.retryEditorPagination();
                setDetails(false);
              }}
            >
              <RotateCcw className="size-3.5" />
              {t("editor.pagination.retry")}
            </Button>
          )}
          <PaginationFeedback editor={editor} />
        </DialogContent>
      </Dialog>
    </>
  );
}
