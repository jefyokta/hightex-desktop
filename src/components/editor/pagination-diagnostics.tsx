import { useRef } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import type { PaginationDiagnostic } from "@/types/pagination/diagnostic";
import { getEditorChapter } from "@/editor/buffer";
import { useScannerNavigation } from "@/hooks/use-scanner-navigation";
import { t } from "@/utils/lang";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import type { EditorDiagnostic } from "@/scanner/navigation";

export type OpenSource = (diagnostic: EditorDiagnostic) => void;

/** Wait for the modal to release focus before moving the editor selection. */
export function usePaginationNavigation(editor: Editor | undefined, close: () => void) {
  const navigate = useScannerNavigation(editor);
  const pending = useRef<EditorDiagnostic | undefined>(undefined);
  const openSource: OpenSource = (diagnostic) => {
    pending.current = diagnostic;
    close();
  };
  const onCloseAutoFocus = (event: Event) => {
    if (!pending.current) return;
    event.preventDefault();
    const diagnostic = pending.current;
    pending.current = undefined;
    void navigate(diagnostic);
  };
  return { navigate, openSource, onCloseAutoFocus };
}

function citationContext(issue: PaginationDiagnostic, editor?: Editor) {
  const { source } = issue;
  if (!source || issue.contentKind !== "citation" || !editor || editor.isDestroyed ||
      getEditorChapter(editor)?.getId() !== source.chapterId) return;
  const { doc } = editor.state;
  const { from } = source;
  if (from < 0 || from >= doc.content.size) return;
  const node = doc.nodeAt(from);
  if (node?.type.name !== "cite" || (source.nodeId && node.attrs.id !== source.nodeId)) return;
  return <CitationExcerpt doc={doc} from={from} />;
}

export function CitationExcerpt({ doc, from }: { doc: Node; from: number }) {
  const node = doc.nodeAt(from);
  if (node?.type.name !== "cite") return null;
  const pos = doc.resolve(from);
  const start = Math.max(pos.start(), from - 60);
  const end = Math.min(pos.end(), from + node.nodeSize + 40);
  const before = doc.textBetween(start, from, " ").trim();
  const after = doc.textBetween(from + node.nodeSize, end, " ").trim();
  if (!before && !after) return;
  return (
    <p className="line-clamp-2 text-sm">
      {start > pos.start() && "…"}{before} <strong>[?]</strong> {after}{end < pos.end() && "…"}
    </p>
  );
}

export function PaginationDiagnostics({
  diagnostics,
  editor,
  onOpenSource,
}: {
  diagnostics: readonly PaginationDiagnostic[];
  editor?: Editor;
  onOpenSource: OpenSource;
}) {
  return (
    <ol
      data-pagination-diagnostics
      className="has-scrollbar max-h-[48dvh] min-w-0 divide-y overflow-y-auto overscroll-contain rounded-lg border text-xs [overflow-wrap:anywhere]"
    >
      {diagnostics.map((issue, index) => {
        const { source, contentKind } = issue;
        const chapter = source?.chapterId.split(".")[1];
        const section = issue.sectionTitle || (chapter && /^\d+$/.test(chapter)
          ? t("editor.pagination.chapter_number", { number: chapter })
          : undefined);
        return (
          <li key={index} className="flex gap-3 p-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted font-medium tabular-nums">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {contentKind ? t(`editor.pagination.issue.${contentKind}`) : t("editor.pagination.pdf_needs_attention")}
                  {section && <span className="text-muted-foreground"> · {section}</span>}
                </span>
                {source && <PaginationSourceAction issue={issue} navigate={onOpenSource} />}
              </div>
              {citationContext(issue, editor)}
              <Collapsible>
                <CollapsibleTrigger className="group flex items-center gap-1 py-1 text-muted-foreground hover:text-foreground">
                  {t("editor.pagination.technical_details")}
                  <ChevronDown className="size-3 transition-transform group-data-[state=open]:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent className="select-text rounded-md bg-muted p-2 font-mono whitespace-pre-wrap">
                  {issue.message}
                  {source && <p className="mt-1 text-muted-foreground">{source.chapterId} · {source.nodeId ?? `PM ${source.from}..${source.to}`}</p>}
                </CollapsibleContent>
              </Collapsible>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function PaginationSourceAction({
  issue,
  navigate,
}: {
  issue: PaginationDiagnostic;
  navigate: OpenSource;
}) {
  const { source } = issue;
  if (!source) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      data-pagination-open-source
      onClick={() => {
        navigate({
          pluginId: "pagination",
          code: issue.code,
          severity: issue.level === "fatal" ? "error" : "warning",
          message: issue.message,
          chapterId: source.chapterId,
          nodeId: source.nodeId,
          source,
        });
      }}
    >
      {t("editor.pagination.open_source")}
    </Button>
  );
}
