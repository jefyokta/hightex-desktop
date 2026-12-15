import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { Chapter } from "@/editor/chapter";
import { CategorySheetReader } from "@/editor/document/category-sheet-reader";
import { editorChapterPath } from "@/workspaces/editor-navigation";
import { documentLinkTarget } from "../../../../shared/document-link";
import { useChapterResume } from "@/hooks/use-chapter-resume";
import { useChapterScroll } from "@/hooks/use-chapter-scroll";
import { useParams as useTargets } from "@/hooks/use-params";
import { paginationReport } from "@/editor/pagination/report-error";
import { openProfileInMainWindow } from "@/utils/open-profile-in-main-window";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { LoadingDocument } from "@/components/editor/loading-document";
import { AbbrevationList } from "./abbreviation-list";
import { t } from "@/utils/lang";
import { useAppLanguage } from "@/hooks/use-app-language";
import { DocumentFieldEditor, isEditableHxcSource } from "./hxc-field-editor";

export function CategorySheet({ chapter, section }: { chapter: Chapter; section: string }) {
  useAppLanguage();
  const host = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { params, setParams } = useTargets();
  const owner = chapter.document;
  const format = owner.categoryFormat;
  const [source, setSource] = useState<{ reader: CategorySheetReader }>();
  const [result, setResult] = useState<{
    section: string;
    source: NonNullable<typeof source>;
    view?: CategorySheetView;
    error?: string;
  }>();
  const [editingField, setEditingField] = useState<{ anchor: HTMLElement; key: string; source: string; type: CategoryField["type"] }>();
  const current = result?.section === section && result.source.reader === source?.reader
    ? result : undefined;
  const busy = !current || current.source !== source;
  const view = current?.view;
  const ready = !!view;
  const error = !busy && current?.error;
  const target = params[params.length - 1];

  useLayoutEffect(() => {
    const element = host.current;
    const pages = view?.pages.map((page) => page.cloneNode(true)) ?? [];
    element?.replaceChildren(...pages);
    element?.querySelectorAll<HTMLElement>("[data-hxc-field][data-hxc-source]").forEach((field) => {
      if (chapter.getVersion() || !isEditableHxcSource(field.dataset.hxcSource ?? "")) return;
      field.tabIndex = 0;
      field.setAttribute("role", "button");
      field.setAttribute("aria-haspopup", "dialog");
      field.title = field.dataset.hxcSource ?? "";
      field.classList.add("cursor-pointer", "rounded-sm", "focus-visible:outline", "focus-visible:outline-2", "focus-visible:outline-primary");
    });
    return () => element?.replaceChildren();
  }, [view]);
  useEffect(() => {
    if (editingField && !editingField.anchor.isConnected) setEditingField(undefined);
  }, [editingField, view]);
  useChapterScroll(chapter.getId(), ready, host, !target);
  useChapterResume(chapter, ready);
  useLayoutEffect(() => {
    if (!ready || !target) return;
    host.current?.querySelector(`#${CSS.escape(target)}`)?.scrollIntoView({ block: "start" });
    setParams([]);
  }, [ready, target, setParams]);

  useEffect(() => {
    if (!format) return;
    const releaseStyle = format.mountStyle(document);
    const reader = new CategorySheetReader(owner, format, () => setSource({ reader }));
    setSource({ reader });
    return () => {
      reader.dispose();
      releaseStyle?.();
    };
  }, [format, owner]);

  useEffect(() => {
    if (!source || !format) return;
    let active = true;
    void source.reader.read(section).then((view) => {
      if (active)
        setResult(view ? { section, source, view } : { section, source, error: t("editor.category_sheet.unavailable") });
    }, (cause) => {
      if (!active || (cause instanceof Error && cause.name === "AbortError")) return;
      setResult({ section, source, error: cause instanceof Error ? cause.message : String(cause) });
      const report = paginationReport(cause, `Rendering category sheet ${section}`);
      if (report) throw report;
    });
    return () => { active = false; };
  }, [format, section, source]);

  function followLink(event: MouseEvent<HTMLDivElement>) {
    const target = event.target instanceof Element
      ? event.target
      : event.target instanceof Node
        ? event.target.parentElement
        : null;
    if (!target) return;
    const field = target.closest<HTMLElement>("[data-hxc-field][data-hxc-source]");
    const sourcePath = field?.dataset.hxcSource;
    if (field && !chapter.getVersion() && sourcePath && isEditableHxcSource(sourcePath)) {
      event.preventDefault();
      setEditingField({ anchor: field, key: field.dataset.hxcField!, source: sourcePath, type: field.dataset.hxcType as CategoryField["type"] });
      return;
    }
    const href = target.closest("a")?.getAttribute("href");
    if (href?.startsWith("#")) {
      event.preventDefault();
      const id = documentLinkTarget(href);
      if (!id) return;
      const target = view?.destinations.get(id);
      if (!target) return;
      if (target === chapter.getChapter()) {
        host.current?.querySelector(`#${CSS.escape(id)}`)?.scrollIntoView({ block: "start" });
      } else {
        setParams([id]);
        navigate(editorChapterPath(owner.id, target, chapter.getVersion()));
      }
      return;
    }
  }

  function openFieldWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (!["Enter", " "].includes(event.key)) return;
    const target = event.target instanceof Element
      ? event.target
      : event.target instanceof Node
        ? event.target.parentElement
        : null;
    const field = target?.closest<HTMLElement>("[data-hxc-field][data-hxc-source]");
    const sourcePath = field?.dataset.hxcSource;
    if (!field || chapter.getVersion() || !sourcePath || !isEditableHxcSource(sourcePath)) return;
    event.preventDefault();
    setEditingField({ anchor: field, key: field.dataset.hxcField!, source: sourcePath, type: field.dataset.hxcType as CategoryField["type"] });
  }

  return (
    <section
      aria-label={chapter.title}
      data-category-sheet={section}
      data-excluded={view?.hidden ? "" : undefined}
    >
      {section === "toa" && (
        <div className="mb-3 flex justify-end">
          <Dialog>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">{t("editor.category_sheet.manage_abbreviations")}</Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
              <DialogTitle>{t("editor.category_sheet.manage_abbreviations")}</DialogTitle>
              <AbbrevationList documentId={owner.id} embedded />
            </DialogContent>
          </Dialog>
        </div>
      )}
      {section === "cv" && (
        <div className="mb-3 flex justify-end">
          <Button size="sm" variant="outline" onClick={() => void openProfileInMainWindow()}>
            {t("document_profile.edit_in_profile")}
          </Button>
        </div>
      )}
      {view?.hidden && <p className="mb-3 text-sm text-muted-foreground">{t("editor.category_sheet.hidden")}</p>}
      {error ? (
        <p role="alert">{error}</p>
      ) : busy && !ready ? (
        <LoadingDocument sectionTitle={chapter.title} />
      ) : null}
      <div ref={host} aria-busy={busy} className="flex flex-col items-center gap-6" onClick={followLink} onKeyDown={openFieldWithKeyboard} />
      {editingField && (
        <DocumentFieldEditor
          field={editingField}
          onClose={() => setEditingField(undefined)}
          onRefresh={() => source?.reader.refresh()}
        />
      )}
    </section>
  );
}
