import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { AlertCircle, Link2, Loader2, RotateCcw } from "lucide-react";
import { paginationKey } from "@/editor/pagination";
import { updateLayoutWarnings } from "@/editor/pagination/diagnostic";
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
  usePaginationNavigation,
} from "./pagination-diagnostics";
import { PaginationFeedback } from "./pagination-feedback";
import { CitationRepair } from "./citation-repair";
import type { PaginationDiagnostic } from "@/types/pagination/diagnostic";
import "@/css/document-notifications.css";
import { toast } from "sonner";

/** Background layout stays in the toolbar; diagnostics open only on demand. */
export function PaginationStatus({ editor }: { editor: Editor | null }) {
  useAppLanguage();
  const [details, setDetails] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const { navigate, openSource, onCloseAutoFocus } = usePaginationNavigation(
    editor ?? undefined,
    () => setDetails(false),
  );
  const warnings = useRef(new Map<string, PaginationDiagnostic>());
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
  const diagnostics = useMemo<PaginationDiagnostic[]>(
    () => [
      ...(state?.issues ?? []).map((issue) => {
        const warning = new ChapterContentError([issue]);
        return {
          message: warning.message,
          code: warning.code,
          level: warning.level,
          source: issue.source,
          contentKind: issue.kind,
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
  const citationsOnly = diagnostics.length > 0 && diagnostics.every(issue => issue.contentKind === "citation");
  const title = failed
    ? t("editor.pagination.layout_unavailable")
    : citationsOnly
      ? t("editor.pagination.citation_count", { count: diagnostics.length })
      : t("editor.pagination.pdf_needs_attention");
  useEffect(() => {
    if (!state?.enabled) {
      if (warnings.current.size) toast.dismiss("document-layout-notice");
      warnings.current.clear();
      return;
    }
    const { current, added } = updateLayoutWarnings(
      warnings.current,
      diagnostics,
      state.pending || Boolean(state.numbering?.pending && !diagnostics.length),
    );
    if (!added && current.size < warnings.current.size)
      toast.dismiss("document-layout-notice");
    warnings.current = current;
    if (!added) return;
    const { key, issue: first } = added;
    const notice = new DocumentPresentationError(
      citationsOnly ? title : first.contentKind
        ? t("editor.pagination.content_hint")
        : first.message,
      <>
        {first.source && (
          <PaginationSourceAction
            issue={first}
            navigate={diagnostic => {
              const source = warnings.current.get(key)?.source;
              if (source) void navigate({ ...diagnostic, source, nodeId: source.nodeId });
            }}
          />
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
  }, [state?.enabled, state?.pending, state?.numbering?.pending, diagnostics]);
  useEffect(() => () => {
    toast.dismiss("document-layout-notice");
  }, [editor]);
  if (!state?.enabled || (!repairing && !working && !failed && !diagnostics.length))
    return null;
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
              if (failed || diagnostics.length) {
                toast.dismiss("document-layout-notice");
                setDetails(true);
              }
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
        <DialogContent
          onCloseAutoFocus={onCloseAutoFocus}
          data-layout-issues
          className="flex max-h-[85dvh] min-w-0 flex-col gap-4 overflow-y-auto p-5 sm:max-w-lg [overflow-wrap:anywhere]"
        >
          <div className="flex items-start gap-3 pr-5">
            <span className="rounded-lg p-2 data-[ui-tone=warning]:bg-amber-500/10 data-[ui-tone=warning]:text-amber-700 dark:data-[ui-tone=warning]:text-amber-400" data-ui-tone={failed ? "danger" : "warning"}>
              <AlertCircle className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {t(state.failed
                  ? "editor.pagination.layout_retry_description"
                  : state.numbering?.error
                    ? "editor.pagination.numbering_failed"
                    : citationsOnly
                      ? "editor.pagination.citation_hint"
                      : "editor.pagination.content_hint")}
              </DialogDescription>
            </div>
          </div>
          {diagnostics.length > 0 && (
            <PaginationDiagnostics
              diagnostics={diagnostics}
              onOpenSource={openSource}
              editor={editor ?? undefined}
            />
          )}
          {(state.error || state.numbering?.error) && (
            <p className="break-words text-xs text-muted-foreground">
              {state.error || state.numbering?.error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PaginationFeedback editor={editor} subtle />
            {failed ? (
              <Button
                data-pagination-retry
                onClick={() => {
                  editor?.commands.retryEditorPagination();
                  setDetails(false);
                }}
              >
                <RotateCcw className="size-3.5" />
                {t("editor.pagination.retry")}
              </Button>
            ) : editor?.isEditable && diagnostics.some(issue => issue.contentKind === "citation") ? (
              <Button size="sm" data-repair-citations onClick={() => setRepairing(true)}>
                <Link2 />
                {t("editor.repair.open")}
              </Button>
            ) : (
              <Button size="sm" onClick={() => setDetails(false)}>{t("common.close")}</Button>
            )}
          </div>
          {editor && repairing && (
            <CitationRepair
              editor={editor}
              close={() => setRepairing(false)}
              onApplied={() => setDetails(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
