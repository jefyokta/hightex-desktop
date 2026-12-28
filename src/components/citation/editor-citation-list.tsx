import { editorClipboard } from "@/workspaces/editor/clipboard";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { CiteUtils } from "bibtex.js";
import { Check, ChevronDown, Copy, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAppLanguage } from "@/hooks/use-app-language";
import { formatCitationBibliography } from "@/utils/citation";
import { t } from "@/utils/lang";
import { CitationUsage, type ReferenceUsageView } from "./citation-usage";
import type { UsageLocation } from "@/editor/document/reference-usage";
import { CitationPages } from "./citation-pages";
import { ReferenceViewer } from "./reference-viewer";
import type { SaveReference } from "@/utils/reference-edit";

interface Props {
  citations: CiteUtils[];
  compact?: boolean;
  onEdit?(citation: CiteUtils): void;
  onSave?: SaveReference;
  usage?: ReferenceUsageView;
  onNavigateUsage?(location: UsageLocation): void;
}

type CopyStyle = "narrative" | "parenthetical";

// Keep author-form keystrokes from reformatting every bibliography entry.
export const EditorCitationList = memo(function EditorCitationList({
  citations,
  compact = false,
  onEdit,
  onSave,
  usage,
  onNavigateUsage,
}: Props) {
  useAppLanguage();
  return (
    <CitationPages citations={citations}>
      {(page) => (
        <div className={compact ? "space-y-1" : "space-y-5"}>
          {page.map((citation) => (
            <CitationCard
              key={citation.getId()}
              citation={citation}
              compact={compact}
              onEdit={onEdit}
              onSave={onSave}
              usage={usage}
              onNavigateUsage={onNavigateUsage}
            />
          ))}
        </div>
      )}
    </CitationPages>
  );
});

function CitationCard({
  compact,
  citation,
  onEdit,
  onSave,
  usage,
  onNavigateUsage,
}: Omit<Props, "citations"> & { citation: CiteUtils }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const presentation = useMemo(
    () => ({
      title: citation.getTitle(),
      author: citation.toCiteA(),
      bibliography: compact ? null : formatCitationBibliography(citation),
    }),
    [citation, compact],
  );

  const copy = async (style: CopyStyle) => {
    try {
      const prefix = style === "narrative" ? "a" : "n";
      await editorClipboard.writeText(
        `\\cite.${prefix}.${citation.getId()}`,
      );
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("citation.copy_failed"));
    }
  };

  const title = presentation.title || t("editor.expandable.citation.untitled");
  const summary = (
    <>
      <span className="line-clamp-2">{title}</span>
      <span className="mt-1 block text-xs font-normal text-muted-foreground">
        {presentation.author}
      </span>
    </>
  );

  return (
    <article
      data-citation-key={citation.getId()}
      className={compact ? "writing-reference" : "px-1 py-1 [overflow-wrap:anywhere]"}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 flex-1 text-sm font-semibold leading-snug">
          {compact ? (
            <ReferenceViewer
              citation={citation}
              usage={usage}
              onSave={onSave}
              editorActions={{ onEdit, onNavigateUsage }}
            >
              <button
                type="button"
                className="block w-full text-left"
                title={title}
                aria-label={t("citation.viewer.view") + " · " + title}
              >
                {summary}
              </button>
            </ReferenceViewer>
          ) : summary}
        </h2>
        <div className="flex shrink-0 items-center">
          <Button
            size={compact ? "icon-sm" : "sm"}
            title={t("editor.expandable.citation.copy_cite_a")}
            variant="outline"
            className="rounded-r-none border-r-0 text-[11px]"
            onClick={() => void copy("narrative")}
          >
            {copied ? (
              <Check className="size-3" />
            ) : (
              <Copy className="size-3" />
            )}
            <span className={compact ? "sr-only" : undefined} aria-live="polite">
              {t(
                copied
                  ? "editor.expandable.citation.copied"
                  : "editor.expandable.citation.copy",
              )}
            </span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="outline"
                className="rounded-l-none"
                aria-label={t("editor.expandable.citation.copy")}
              >
                <ChevronDown className="size-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void copy("narrative")}>
                {t("editor.expandable.citation.copy_cite_a")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void copy("parenthetical")}>
                {t("editor.expandable.citation.copy_cite")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {!compact && (
        <>
          <div className="mt-2">
            <p className="wrap-break-word whitespace-pre-wrap text-xs leading-5">
              {presentation.bibliography}
            </p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <ReferenceViewer citation={citation} usage={usage} onSave={onSave} />
            {onEdit && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onEdit(citation)}
                className="h-auto px-0 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground"
              >
                <Pencil className="size-3" />
                {t("editor.expandable.citation.edit_authors")}
              </Button>
            )}
          </div>
          <CitationUsage
            referenceKey={citation.getId()}
            usage={usage}
            onNavigate={onNavigateUsage}
          />
        </>
      )}
    </article>
  );
}
