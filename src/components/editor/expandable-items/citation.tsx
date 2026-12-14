import { BookMarked, Plus, Quote, Search } from "lucide-react";
import { useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import { Zotero } from "@/assets/icons/zotero";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BibtexImportDialog } from "@/components/citation/bibtex-import-dialog";
import { CitationAuthorsDialog } from "@/components/citation/citation-authors-dialog";
import { EditorCitationList } from "@/components/citation/editor-citation-list";
import { ZoteroImportDialog } from "@/components/citation/zotero-import-dialog";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useBibtexImport } from "@/hooks/use-bibtex-import";
import { useCitationAuthors } from "@/hooks/use-citation-authors";
import { useCitationLibrary } from "@/hooks/use-citation-library";
import { useZoteroImport } from "@/hooks/use-zotero-import";
import { useCurrentEditor } from "@/hooks/use-editor";
import { ReferencePickerDialog } from "@/components/citation/reference-picker-dialog";
import { t } from "@/utils/lang";
import { useParams } from "react-router-dom";
import { useReferenceUsage } from "@/hooks/use-reference-usage";
import { useScannerNavigation } from "@/hooks/use-scanner-navigation";

export function Citation() {
  useAppLanguage();
  const library = useCitationLibrary();
  const { loading, error, filtered, query, setQuery, retry } = library;
  const bibtex = useBibtexImport(library.importBibtex);
  const zotero = useZoteroImport(library.importBibtex);
  const authors = useCitationAuthors(library.updateAuthors);
  const { editor } = useCurrentEditor();
  const { id } = useParams();
  const usage = useReferenceUsage(id);
  const navigateUsage = useScannerNavigation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const insertion = useRef<{ editor: Editor; state: EditorState }>();

  const openPicker = (open: boolean) => {
    insertion.current =
      open && editor ? { editor, state: editor.state } : undefined;
    setPickerOpen(open);
  };

  const insertReference = (key: string) => {
    const target = insertion.current;
    openPicker(false);
    if (
      !target ||
      target.editor !== editor ||
      editor.isDestroyed ||
      !editor.isEditable
    )
      return;
    if (editor.state.doc !== target.state.doc) return;
    const { from, to } = target.state.selection;
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from, to },
        { type: "cite", attrs: { cite: key, citeA: false } },
      )
      .run();
  };

  return (
    <div
      data-tour="editor-citation-library"
      className="flex h-full flex-col bg-background"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-1">
        <h2 className="text-base font-semibold">{t("editor.expandable.citation.title")}</h2>
        <Button
          data-insert-citation
          size="sm"
          onClick={() => openPicker(true)}
          disabled={!editor?.isEditable}
        >
          <Quote className="size-4" />
          {t("editor.inline.citation_add")}
        </Button>
      </div>
      <div className="shrink-0 px-4 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            title={t("editor.expandable.citation.description")}
            aria-label={t("editor.expandable.citation.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("editor.expandable.citation.search")}
            className="h-9 rounded-md border-transparent bg-muted pl-10 pr-4"
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {loading && (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="p-3">
                <div className="h-4 w-1/3 motion-safe:animate-pulse rounded bg-muted" />

                <div className="mt-3 h-3 w-full motion-safe:animate-pulse rounded bg-muted" />

                <div className="mt-2 h-3 w-5/6 motion-safe:animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <BookMarked className="h-10 w-10 text-muted-foreground" />

            <h2 className="mt-4 text-sm font-medium">
              {t("editor.expandable.citation.empty")}
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              {t("editor.expandable.citation.empty_description")}
            </p>
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="space-y-3 py-8 text-center text-sm text-destructive"
          >
            <p>{t("citation.load_failed")}</p>
            <Button variant="outline" onClick={retry}>
              {t("dashboard.retry")}
            </Button>
          </div>
        )}
        {!loading && !error && filtered.length > 0 && (
          <EditorCitationList
            compact
            citations={filtered}
            onEdit={authors.edit}
            onSave={library.updateDetails}
            usage={usage}
            onNavigateUsage={(location) =>
              void navigateUsage({
                pluginId: "reference-usage",
                code: "usage",
                message: location.excerpt,
                severity: "warning",
                chapterId: location.chapterId,
                path: location.path,
                nodeId: location.nodeId,
              })
            }
          />
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1 bg-card px-3 py-3">
        <Button
          size="sm"
          variant="ghost"
          className="min-w-fit flex-1 gap-1.5 rounded-md px-2 text-xs whitespace-nowrap"
          disabled={loading || error}
          onClick={() => bibtex.setOpen(true)}
        >
          <Plus className="size-4 shrink-0" />
          {t("citation.add_reference")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="min-w-fit flex-1 gap-1.5 rounded-md px-2 text-xs whitespace-nowrap"
          disabled={loading || error}
          onClick={zotero.openImport}
        >
          <Zotero className="size-3.5 shrink-0 fill-current" />
          {t("citation.import_zotero")}
        </Button>
      </div>
      <BibtexImportDialog form={bibtex} />
      <ZoteroImportDialog importer={zotero} />
      <CitationAuthorsDialog form={authors} />
      <ReferencePickerDialog
        open={pickerOpen && insertion.current?.editor === editor}
        onOpenChange={openPicker}
        onChoose={insertReference}
      />
    </div>
  );
}
