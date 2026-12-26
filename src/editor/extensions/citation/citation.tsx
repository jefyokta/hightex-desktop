import { useReviewPresentation } from "@/editor/review-state";
import { liveQuery } from "dexie";
import { useConfig } from "@/hooks/use-config";
import { ReferencePicker } from "@/components/citation/reference-picker";
import { useAppLanguage } from "@/hooks/use-app-language";
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { citationKeyLabel, isManualCitation } from "@/utils/citation-keys";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { ReferenceRepository } from "@/editor/storage/reference-repository";
import { citationFallback, resolveCitation } from "./resolve";
import { replaceCitationKeys } from "./repair";
import { CiteUtils } from "bibtex.js";
import { t } from "@/utils/lang";
import { CitationPresentation, type CitationStatus } from "./presentation";
import { CategoryFormat } from "@/document-engine/category";

const subscribeWithoutNumbering = () => () => {};
const noNumbering = () => undefined;

type CitationItemProps = {
  cite: CiteRecord;
  onRemove?: () => void;
  selected?: boolean;
};

const CitationItem = ({ cite, onRemove, selected }: CitationItemProps) => {
  let author: string;
  let title: string | undefined;
  try {
    const utils = new CiteUtils(cite.bib).setId(cite.key);
    author = utils.toCite();
    title = utils.getTitle();
  } catch {
    author = t("editor.pagination.issue.citation");
    title = citationKeyLabel(cite.key);
  }

  return (
    <div
      data-citation-key={cite.key}
      data-citation-selected={selected || undefined}
      tabIndex={selected ? -1 : undefined}
      className="flex items-center gap-3 px-3 py-2.5"
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-foreground">
          {author}
        </div>

        <div className="line-clamp-2 text-xs text-muted-foreground">
          {title}
        </div>
      </div>

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="
            shrink-0 rounded-md p-1
            text-muted-foreground
            hover:bg-accent hover:text-accent-foreground
          "
          aria-label={t("editor.inline.citation_remove")}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
};

export const Citation: React.FC<NodeViewProps> = ({
  editor,
  node,
  updateAttributes,
}) => {
  useAppLanguage();
  const { config } = useConfig();
  const repository = useMemo(() => new ReferenceRepository(), []);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"view" | "add">("view");
  const [replacing, setReplacing] = useState<string>();

  const [loaded, setLoaded] = useState<{
    ids: readonly string[];
    records: CiteRecord[];
    error?: boolean;
  }>();

  const [search, setSearch] = useState("");
  const [selectedReference, setSelectedReference] = useState<string>();
  const referencesList = useRef<HTMLDivElement>(null);
  const source = editor.storage.cite?.csl;
  const preview = useReviewPresentation(editor);
  const currentPresentation = useSyncExternalStore(source?.subscribe ?? subscribeWithoutNumbering, source?.get ?? noNumbering);
  const presentation = preview?.model.cslCitations ?? currentPresentation;
  const numeric = source?.mode === "numeric-csl";

  const manual = isManualCitation(node.attrs.manual);
  const citeIds = useMemo<string[]>(
    () => typeof node.attrs.cite === "string" ? node.attrs.cite.split("|").filter(Boolean) : [],
    [node.attrs.cite],
  );
  const resolved = !manual && presentation && presentation !== "error"
    ? CategoryFormat.resolvedCitation(presentation, citeIds, node.attrs.citeA === true) : undefined;

  useEffect(() => {
    if (!open || !selectedReference || !loaded) return;
    const frame = requestAnimationFrame(() => {
      const card = referencesList.current?.querySelector<HTMLElement>("[data-citation-selected]");
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, selectedReference, loaded]);

  useEffect(() => {
    if (manual) {
      setLoaded({ ids: citeIds, records: [] });
      return;
    }
    if (preview) {
      const records = citeIds.flatMap(key => {
        const bib = preview.model.references[key];
        return bib ? [{ key, bib }] : [];
      });
      setLoaded({ ids: citeIds, records });
      return;
    }
    // CSL already observes the document. Only its open details need raw records.
    if (source && !open) return;
    const subscription = liveQuery(() => repository.get(citeIds)).subscribe({
      next: (records) => setLoaded({ ids: citeIds, records }),
      error: () => setLoaded({ ids: citeIds, records: [], error: true }),
    });
    return () => subscription.unsubscribe();
  }, [citeIds, manual, repository, source, open, preview]);

  const citation: { status: CitationStatus; text: string } = (() => {
    if (resolved) return { status: resolved.missing.length ? "error" : "ready", text: resolved.tokens.map(({ text }) => text).join("") };
    if (source && !manual && presentation === undefined) return { status: "loading", text: t("common.loading") };
    if (source && !manual && presentation === "error") return { status: "error", text: citationFallback(node.attrs.cite) };
    if (!manual && loaded?.ids !== citeIds)
      return { status: "loading", text: t("common.loading") };
    try {
      if (!manual && loaded?.error)
        throw Error("Citation unavailable");
      return {
        status: "ready",
        text: resolveCitation(node.attrs, loaded?.records ?? []),
      };
    } catch {
      return { status: "error", text: citationFallback(node.attrs.cite) };
    }
  })();
  const records = loaded?.ids === citeIds ? loaded.records : [];
  const missing = open && !manual && loaded?.ids === citeIds && !loaded.error
    ? citeIds.filter((key) =>
        resolved?.missing.includes(key) || !records.some((cite) => cite.key === key),
      )
    : [];
  const cites = missing.length ? records.filter(({ key }) => !missing.includes(key)) : records;
  const backToList = () => {
    setReplacing(undefined);
    setMode("view");
    setSearch("");
  };

  const addCitation = (id: string) => {
    if (replacing !== undefined) {
      if (missing.includes(replacing)) {
        updateAttributes({ cite: replaceCitationKeys(citeIds, new Map([[replacing, id]])) });
      }
      backToList();
      return;
    }
    if (citeIds.includes(id)) {
      return;
    }

    updateAttributes({
      cite: [...citeIds, id].join("|"),
    });
  };

  const removeCitation = (id: string) => {
    updateAttributes({
      cite: citeIds.filter((citeId: string) => citeId !== id).join("|"),
    });
  };

  return (
    <NodeViewWrapper as="span">
      <Popover
        modal
        open={open}
        onOpenChange={(value) => {
          setOpen(value);

          if (!value) {
            backToList();
            setSelectedReference(undefined);
          }
        }}
      >
        <PopoverTrigger asChild>
          <CitationPresentation
            data-cite={node.attrs.id}
            status={citation.status}
            text={citation.text}
          >
            {resolved?.tokens.map((token, index) => token.reference ? (
              <button
                key={index}
                type="button"
                aria-haspopup="dialog"
                className="inline border-0 bg-transparent p-0 text-inherit [font:inherit] [letter-spacing:inherit]"
                onClick={(event) => {
                  event.stopPropagation();
                  setSelectedReference(token.reference);
                  setMode("view");
                  setOpen(true);
                }}
              >
                {token.text}
              </button>
            ) : token.text)}
          </CitationPresentation>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          className="
            w-100 max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border
            border-border bg-popover p-0 text-popover-foreground shadow-lg
          "
        >
          {mode === "add" ? (
            <>
              <div className="flex items-center gap-2 border-b px-4 py-3">
                <button
                  type="button"
                  aria-label={t("editor.inline.toolbar_back")}
                  onClick={backToList}
                  className="
                    rounded-md px-2 py-1 text-sm
                    text-muted-foreground
                    hover:bg-accent hover:text-accent-foreground
                  "
                >
                  ←
                </button>

                <div className="min-w-0">
                  <h2 className="text-sm font-semibold">
                    {t(replacing ? "editor.inline.citation_replace" : "editor.inline.citation_add")}
                  </h2>

                  <p className="truncate text-xs text-muted-foreground">
                    {t("editor.inline.citation_choose")}
                  </p>
                </div>
              </div>

              <div className="p-3">
                {open && (
                  <ReferencePicker
                    autoFocus
                    query={search}
                    onQueryChange={setSearch}
                    zotero={config?.zotero}
                    selectedKeys={citeIds}
                    onChoose={addCitation}
                  />
                )}
              </div>
            </>
          ) : (
            <>
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold">
                  {t("editor.inline.citation")}
                </h2>

                <p className="text-xs text-muted-foreground">
                  {t("editor.inline.citation_manage")}
                </p>
              </div>

              <div className="max-h-[55dvh] overflow-y-auto p-3">
                {[...new Set(missing)].map((key) => (
                  <div key={key} data-missing-citation className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3">
                    <span className="min-w-24 flex-1 text-sm [overflow-wrap:anywhere]">
                      {citeIds.length === 1
                        ? t("editor.inline.citation_unavailable")
                        : t("editor.inline.citation_missing", { number: citeIds.indexOf(key) + 1 })}
                      {citationKeyLabel(key) !== "?" && <span className="block text-xs text-muted-foreground">{key}</span>}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setReplacing(key);
                        setMode("add");
                      }}
                    >
                      {t("editor.inline.citation_replace")}
                    </Button>
                  </div>
                ))}
                {cites.length > 0 ? (
                  <div ref={referencesList} className="divide-y divide-border rounded-lg border border-border">
                    {cites.map((cite) => (
                      <CitationItem
                        key={cite.key}
                        cite={cite}
                        selected={selectedReference === cite.key}
                        onRemove={() => removeCitation(cite.key)}
                      />
                    ))}
                  </div>
                ) : !missing.length && (
                  <div className="rounded-lg border border-dashed border-border px-3 py-8 text-center text-sm text-muted-foreground">
                    {t("editor.inline.citations_none")}
                  </div>
                )}

                {!missing.length && <button
                  type="button"
                  onClick={() => setMode("add")}
                  className="
                    mt-2 flex w-full items-center justify-center
                    gap-2 rounded-lg border border-dashed
                    border-border px-3 py-2
                    text-sm text-muted-foreground
                    transition-colors
                    hover:border-ring hover:bg-accent hover:text-accent-foreground
                  "
                >
                  <Plus size={15} />
                  {t("editor.inline.citation_add")}
                </button>}
              </div>

              {!numeric && <div className="border-t px-3 py-3">
                <div className="mb-2 px-1 text-xs font-medium text-muted-foreground">
                  {t("editor.inline.citation_format")}
                </div>

                <Tabs
                  value={node.attrs.citeA ? "author" : "standard"}
                  onValueChange={(value) =>
                    updateAttributes({
                      citeA: value === "author",
                    })
                  }
                >
                  <TabsList className="grid h-9 w-full grid-cols-2">
                    <TabsTrigger value="standard">
                      {t("editor.inline.citation_standard")}
                    </TabsTrigger>

                    <TabsTrigger value="author">
                      {t("editor.inline.citation_author")}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>}
            </>
          )}
        </PopoverContent>
      </Popover>
    </NodeViewWrapper>
  );
};
