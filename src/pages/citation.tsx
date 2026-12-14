import { useAppLanguage } from "@/hooks/use-app-language";
import { useCallback, useMemo, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { Zotero } from "@/assets/icons/zotero";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CitationList } from "@/components/citation/citation-list";
import { BibtexImportDialog } from "@/components/citation/bibtex-import-dialog";
import { ZoteroImportDialog } from "@/components/citation/zotero-import-dialog";
import { useCitationLibrary } from "@/hooks/use-citation-library";
import { useBibtexImport } from "@/hooks/use-bibtex-import";
import { useZoteroImport } from "@/hooks/use-zotero-import";
import { t } from "@/utils/lang";
import { Page } from "@/components/dashboard/page";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useReferenceUsage } from "@/hooks/use-reference-usage";
import { useCitationCleanup } from "@/hooks/use-citation-cleanup";

const filters = ["all", "used", "unused"] as const;
type UsageFilter = (typeof filters)[number];

export const Citation = () => {
  useAppLanguage();
  const usage = useReferenceUsage();
  const cleanup = useCitationCleanup();
  const {
    citations,
    loading,
    error,
    retry,
    query,
    setQuery,
    filtered,
    deleteCitation,
    importBibtex,
    updateDetails,
  } = useCitationLibrary();
  const bibtex = useBibtexImport(importBibtex);
  const zotero = useZoteroImport(importBibtex);

  const [filter, setFilter] = useState<UsageFilter>("all");
  const isCited = useCallback(
    (key: string) => Boolean(usage.byKey.get(key)?.length),
    [usage.byKey],
  );
  const used = useMemo(
    () => citations.filter(cite => isCited(cite.getId())).length,
    [citations, isCited],
  );
  const counts = { all: citations.length, used, unused: citations.length - used };
  const active = usage.status === "ready" ? filter : "all";
  const visible = useMemo(
    () => active === "all" ? filtered : filtered.filter(cite =>
      isCited(cite.getId()) === (active === "used"),
    ),
    [active, filtered, isCited],
  );
  const hasFilter = Boolean(query.trim()) || active !== "all";

  return (
    <Page
      tone="ink"
      title={t("citation.library")}
      description={t("citation.library_hint")}
      actions={
        <>
          <Button
            variant="secondary"
            data-tour="reference-zotero"
            onClick={zotero.openImport}
            disabled={loading}
          >
            <Zotero className="size-4 fill-current" />
            {t("citation.import_zotero")}
          </Button>
          <Button
            className="workspace-primary"
            data-tour="reference-add"
            onClick={() => bibtex.setOpen(true)}
            disabled={loading}
          >
            <Plus className="size-4" />
            {t("citation.add_reference")}
          </Button>
        </>
      }
    >
      <section className="workspace-library min-w-0">
        <div className="sticky top-0 z-10 bg-background pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-auto basis-80">
              <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
              <Input
                data-tour="reference-search"
                type="search"
                aria-label={t("citation.search_hint")}
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder={t("citation.search_hint")}
                className="h-10 pl-10"
              />
            </div>
            <div role="group" aria-label={t("citation.library_title")} className="flex flex-wrap gap-0.5 rounded-lg bg-muted p-1">
              {filters.map(key => (
                <button
                  key={key}
                  type="button"
                  className="library-filter flex min-h-8 grow items-center justify-center gap-2 rounded-md px-3 text-xs transition-colors disabled:opacity-60"
                  aria-pressed={active === key}
                  disabled={loading || error || (key !== "all" && usage.status !== "ready")}
                  onClick={(event) => {
                    setFilter(key);
                    event.currentTarget.closest("#workspace-content")?.scrollTo({ top: 0 });
                  }}
                >
                  {t(`citation.filter_${key}`)}
                  <span className="tabular-nums">
                    {loading || error || (key !== "all" && usage.status !== "ready") ? "—" : counts[key]}
                  </span>
                </button>
              ))}
            </div>
          </div>
          {query.trim() && (
            <p role="status" className="mt-2 text-xs text-muted-foreground">
              {t("citation.count", { count: visible.length })}
            </p>
          )}
        </div>
        {loading ? (
          <p
            role="status"
            className="p-8 text-center text-sm text-muted-foreground"
          >
            {t("citation.loading")}
          </p>
        ) : error ? (
          <EmptyState
            role="alert"
            compact
            title={t("citation.load_failed")}
            action={
              <Button variant="secondary" onClick={retry}>
                {t("dashboard.retry")}
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            data-tour="reference-empty"
            compact
            title={hasFilter ? t("dashboard.no_results") : t("citation.empty")}
            action={
              hasFilter ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  {t("dashboard.clear_filters")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <CitationList
            cites={visible}
            onDelete={deleteCitation}
            usage={usage}
            onSave={updateDetails}
          />
        )}
        {citations.length > 0 && !loading && !error && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
            <p className="min-w-48 flex-1 text-xs leading-relaxed text-muted-foreground">
              {t("citation.cleanup_scope")}
            </p>
            <Button
              variant="secondary"
              className="library-cleanup text-xs"
              disabled={loading || error || cleanup.cleaning || !citations.length}
              onClick={() => void cleanup.deleteUnusedCitations()}
            >
              <Trash2 />
              {t(cleanup.cleaning
                ? "settings.data.unused_citations.checking"
                : "settings.data.unused_citations.action")}
            </Button>
          </div>
        )}
      </section>

      <BibtexImportDialog form={bibtex} />
      <ZoteroImportDialog importer={zotero} />
    </Page>
  );
};
