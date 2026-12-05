import { useAppLanguage } from "@/hooks/use-app-language";
import { memo, useMemo } from "react";
import type { CiteUtils } from "bibtex.js";
import { BookOpen, Copy, Trash } from "lucide-react";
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
    await navigator.clipboard.writeText(text);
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
        <div className="space-y-3 pb-4">
          {page.map((cite) => (
            <div
              data-tour="reference-library"
              data-citation-key={cite.getId()}
              key={cite.getId()}
              className="rounded-xl border bg-card transition-colors hover:border-primary/25"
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

  return (
    <div className="group flex items-start justify-between gap-3 p-5">
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
          <BookOpen aria-hidden="true" className="size-3.5" />
          {details.year && <span className="font-medium">{details.year}</span>}
          {details.type && (
            <span className="rounded-md bg-muted px-1.5 py-0.5">
              <ReferenceType type={details.type} />
            </span>
          )}
        </div>
        <ReferenceViewer citation={cite} usage={usage} onSave={onSave}>
          <button
            type="button"
            className="block rounded-sm text-left text-sm font-semibold leading-relaxed hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]"
          >
            {details.title || t("editor.expandable.citation.untitled")}
          </button>
        </ReferenceViewer>
        <div className="mt-1.5">
          <div className="text-xs leading-relaxed text-muted-foreground">
            {cite.toCiteA()}
          </div>
          {details.publication && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
              {details.publication}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <ReferenceViewer citation={cite} usage={usage} onSave={onSave} />
            {details.doi && (
              <ReferenceSourceLink href={details.doi.url}>
                DOI{" "}
                <span className="max-w-56 truncate">{details.doi.label}</span>
              </ReferenceSourceLink>
            )}
            {details.sourceLink && (
              <ReferenceSourceLink href={details.sourceLink}>
                {t("citation.viewer.sources")}
              </ReferenceSourceLink>
            )}
          </div>
          <CitationUsage referenceKey={cite.getId()} usage={usage} />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          onClick={() => onCopy(citation)}
          variant="ghost"
          size="icon-sm"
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
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          aria-label={t("citation.delete")}
          title={t("citation.delete")}
        >
          <Trash className="size-3.5" />
        </Button>
      </div>
    </div>
  );
};
