import { editorClipboard } from "@/workspaces/editor/clipboard";
import { useAppLanguage } from "@/hooks/use-app-language";
import { memo, useMemo, useRef } from "react";
import type { CiteUtils } from "bibtex.js";
import { Copy, Trash } from "lucide-react";
import { t } from "@/utils/lang";
import { toast } from "sonner";
import { CitationUsage, type ReferenceUsageView } from "./citation-usage";
import { CitationPages } from "./citation-pages";
import { Button } from "@/components/ui/button";
import { referenceDetails } from "@/utils/reference-details";
import { ReferenceViewer } from "./reference-viewer";
import { ReferenceSourceLink } from "./reference-source-link";
import { ReferenceType } from "./reference-type";
import type { SaveReference } from "@/utils/reference-edit";

const copyCitation = async (text: string) => {
  try {
    await editorClipboard.writeText(text);
    toast.success(t("citation.copied"));
  } catch {
    toast.error(t("citation.copy_failed"));
  }
};

type CitationRowProps = {
  cite: CiteUtils;
  onDelete: (id: string) => void;
  onCopy: (text: string) => void;
  usage?: ReferenceUsageView;
  onSave?: SaveReference;
};

export const CitationList = memo(function CitationList({
  cites,
  onDelete,
  usage,
  onSave,
}: Omit<CitationRowProps, "cite" | "onCopy"> & { cites: CiteUtils[] }) {
  useAppLanguage();
  return (
    <CitationPages citations={cites}>
      {(page) => (
        <div className="workspace-list-box space-y-1">
          {page.map((cite) => (
            <div
              data-tour="reference-library"
              data-citation-key={cite.getId()}
              key={cite.getId()}
              className="workspace-list-row rounded-lg wrap-anywhere"
            >
              <CitationRow
                cite={cite}
                onDelete={onDelete}
                onCopy={copyCitation}
                usage={usage}
                onSave={onSave}
              />
            </div>
          ))}
        </div>
      )}
    </CitationPages>
  );
});

const CitationRow = ({
  cite,
  onDelete,
  onCopy,
  usage,
  onSave,
}: CitationRowProps) => {
  const citation = useMemo(() => cite.toCite(), [cite]);
  const details = useMemo(() => referenceDetails(cite), [cite]);
  const authorDate = cite.toCiteA();
  const viewerTrigger = useRef<HTMLButtonElement>(null);

  return (
    <div
      className="library-entry grid cursor-pointer items-center gap-x-4 gap-y-1 px-3 py-3"
      onClick={(event) => {
        const target = event.target;
        if (
          !(target instanceof Element) ||
          !event.currentTarget.contains(target) ||
          target.closest("button, a, .library-usage, .library-actions")
        )
          return;
        viewerTrigger.current?.click();
      }}
    >
      <div className="min-w-0">
        <ReferenceViewer citation={cite} usage={usage} onSave={onSave}>
          <button
            ref={viewerTrigger}
            type="button"
            className="block rounded-sm text-left text-sm font-semibold leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]"
          >
            {details.title || t("editor.expandable.citation.untitled")}
          </button>
        </ReferenceViewer>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs leading-relaxed text-muted-foreground">
          <span>{authorDate}</span>
          {details.year && !authorDate.includes(details.year) && (
            <span className="tabular-nums">{details.year}</span>
          )}
          {details.publication && <em>{details.publication}</em>}
          {details.type && (
            <span className="library-type"><ReferenceType type={details.type} /></span>
          )}
          {details.doi && (
            <ReferenceSourceLink href={details.doi.url}>
              DOI{" "}
              <span className="max-w-full truncate">{details.doi.label}</span>
            </ReferenceSourceLink>
          )}
          {details.sourceLink && (
            <ReferenceSourceLink href={details.sourceLink}>
              {t("citation.viewer.sources")}
            </ReferenceSourceLink>
          )}
        </div>
      </div>
      <div className="library-kind text-xs text-muted-foreground">
        {details.type && <ReferenceType type={details.type} />}
      </div>
      <div className="library-usage min-w-0 [&>*]:mt-0">
        <CitationUsage referenceKey={cite.getId()} usage={usage} compact />
      </div>
      <div className="library-actions flex items-center gap-1">
        <Button
          type="button"
          onClick={() => onCopy(citation)}
          variant="ghost"
          size="icon-sm"
          className="rounded-full"
          aria-label={t("citation.copy")}
          title={t("citation.copy")}
        >
          <Copy className="size-3.5 text-muted-foreground" />
        </Button>

        <Button
          type="button"
          onClick={() => onDelete(cite.getId())}
          variant="ghost"
          size="icon-sm"
          className="rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={t("citation.delete")}
          title={t("citation.delete")}
        >
          <Trash className="size-3.5" />
        </Button>
      </div>
    </div>
  );
};
