import { MathEditor } from "@/editor/extensions/math/math-editor";
import { useIPC } from "@/hooks/use-ipc";
import { useChapterTarget } from "@/hooks/use-chapter-target";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useWriting } from "@/mcp/writing-control";
import { NavBar } from "../components/editor/navbar";
import { EditorContent } from "@tiptap/react";
import { useChapterEditor } from "@/editor/chapter/use-chapter-editor";

import "./../css/editor.css";
import "katex/dist/katex.css";

import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useParams as param } from "@/hooks/use-params";

import { EditorParams } from "../types/params/editor";
import { Manager } from "../editor/manager";

import { useZoom } from "../hooks/use-zoom";
import { Chapter } from "../editor/chapter/chapter";
import { useCurrentEditor } from "../hooks/use-editor";
import { useChapterScroll } from "@/hooks/use-chapter-scroll";
import { EditorContentError } from "../exception/editor-content-error";
import { Document } from "@/editor/document";
import { Storage } from "@/editor/storage";
import { ChapterNotFound } from "@/exception/chapter-not-found";
import { ContextMenuPopup } from "@/components/context-menu";
import { FindReplaceBar } from "@/components/editor/find-replace-bar";
import { EditorContextMenu } from "@/editor/context-menu";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { TableMenu } from "@/editor/components/table-menu";
import { refreshTableColumns } from "@/editor/extensions/table/presentation";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";
import { toast } from "sonner";
import { FrozenChapter } from "@/components/editor/non-tiptap-editor/frozen-chapter";
import { BubbleMenu } from "@/components/editor/bubble-menu";
import { useConfig } from "@/hooks/use-config";
import { uniqId } from "@/utils/uniq-id";
import { ZoomUI } from "@/components/editor/zoom-ui";
import { LoadingDocument } from "@/components/editor/loading-document";
import { CategoryDesktopUpdateButton } from "@/components/category/desktop-update-button";
import { CategoryDesktopVersion } from "@/document-engine/category/desktop-version";
import { CategoryPackageUnavailable } from "@/exception/category-package-error";
import { DocumentProfileNotice } from "@/components/editor/document-profile-notice";
import { documentFiles } from "@/editor/document/files/source";
import { DocumentCategoryFormat } from "@/editor/storage/document-category-format";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { flushDocumentChanges } from "@/editor/document/files/archive";
import { refreshCloudAcademic } from "@/cloud/academic-data";
import { EditorPagination } from "@/editor/pagination";
import { SectionCompositionEditor } from "@/components/editor/section-composition-editor";
import { hasChapterComposition } from "@/document-engine/adapters/editor-composition";
import { DocumentMetadataObserver } from "@/editor/document/metadata-observer";
import { paginationReport } from "@/editor/pagination/report-error";
import { chapterReadingPosition } from "@/editor/chapter/reading-position";
import { useChapterResume } from "@/hooks/use-chapter-resume";
import { editorChapterPath } from "@/workspaces/editor-navigation";
import { decodeScannerDiagnostic } from "@/scanner/navigation";
import { CategoryEditorNavigation } from "@/editor/document/category-navigation";
import { chapterLabel } from "@/editor/chapter/outline";

export const Editor: React.FC = () => {
  const { id, chapter, version } = useParams<EditorParams>();
  const location = useLocation();
  if (id && !chapter && !version) {
    const target = chapterReadingPosition.read(id) ?? "1";
    return (
      <Navigate
        replace
        to={{
          pathname: editorChapterPath(id, target),
          search: location.search,
          hash: location.hash,
        }}
        state={{
          ...location.state,
          chapterResume: { documentId: id, chapter: target },
        }}
      />
    );
  }
  return <DocumentEditorBody />;
};

const DocumentEditorBody: React.FC = () => {
  const { zoom, showZoomUI, containerRef, zoomIn, zoomOut } = useZoom();

  const { id, version, chapter } = useParams<EditorParams>();
  const navigate = useNavigate();
  const location = useLocation();
  const routeLocation = useRef(location);
  routeLocation.current = location;
  const [loadedChapter, setLoadedChapter] = useState<Chapter | null>(null);
  const [loadError, setLoadError] = useState("");
  const [formatUnavailable, setFormatUnavailable] = useState<CategoryPackageUnavailable>();
  const [packageProgress, setPackageProgress] = useState<CategoryPackageProgress>();
  const [formatCheckFailed, setFormatCheckFailed] = useState(false);
  const [formatCheckRetry, setFormatCheckRetry] = useState(0);
  const session = useRef<{ id: string; format?: CategoryPackageIdentity }>();
  const [deferred, setDeferred] = useState<string>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [pendingFormat, setPendingFormat] = useState<CategoryCatalogRevision>();
  const minimumDesktopVersion = pendingFormat?.minDesktopVersion;
  const requiresDesktopUpdate = minimumDesktopVersion && !CategoryDesktopVersion.supports(minimumDesktopVersion);
  const [applyingFormat, setApplyingFormat] = useState(false);
  const { editor } = useCurrentEditor();
  const writing = useWriting(version ? undefined : id, editor, key => {
    if (id) navigate(editorChapterPath(id, key));
  });
  const [, refreshMetadata] = useState(0);
  const chapterId = `${id}.${chapter ?? "1"}${version ? `.${version}` : ""}`;
  // Opening an HXC sheet can reuse the document already open in this window.
  const sheet = loadedChapter &&
    loadedChapter.getDocumentId() === id &&
    (loadedChapter.getVersion() ?? undefined) === version &&
    loadedChapter.document.categoryFormat
      ? CategoryEditorNavigation.chapters(loadedChapter.document).find(
          (item) => item.getId() === chapterId && CategoryEditorNavigation.sheetId(item),
        )
      : undefined;
  const currentChapter =
    sheet ?? (loadedChapter?.getId() === chapterId ? loadedChapter : null);
  const observedDocument = currentChapter?.document;
  const observedFormat = observedDocument?.categoryFormat?.identity;
  const observedCategory = observedDocument?.category?.id;
  const requestedFinding = useMemo(() => {
    const query = new URLSearchParams(location.search),
      value = query.get("diagnostic");
    if (!value || decodeScannerDiagnostic(value)?.chapterId !== chapterId)
      return;
    return { value, key: query.get("request") ?? value };
  }, [location.search, chapterId]);
  const { config } = useConfig();

  const [editorKey, setEditorKey] = useState(uniqId());

  useLayoutEffect(() => {
    if (!sheet) return;
    if (Document.current?.getId() !== sheet.getId()) Document.setCurrentChapter(sheet);
    if (sheet !== loadedChapter) setLoadedChapter(sheet);
  }, [loadedChapter, sheet]);

  useEffect(() => {
    if (!observedDocument) return;
    const observer = new DocumentMetadataObserver(
      observedDocument,
      () => {
        const current = Document.current;
        if (current?.document === observedDocument) Chapter.setInstance(current);
        refreshMetadata((revision) => revision + 1);
        setLoadError("");
      },
      (error) => {
        setLoadError(error instanceof Error ? error.message : String(error));
        const report = paginationReport(
          error,
          `Refreshing document metadata ${observedDocument.id}`,
        );
        if (report) throw report;
        toast.error(t("open_file.open_failed"), {
          description: error instanceof Error ? error.message : String(error),
        });
      },
    );
    return () => observer.stop();
  }, [observedDocument]);

  useEffect(() => {
    const unsubscribe = Manager.app.on("document:category-switched", ({ document }) => {
      if (document.id !== id) return;
      session.current = { id: document.id, format: document.categoryFormat };
      setLoadedChapter(null);
      setLoadAttempt((attempt) => attempt + 1);
    });
    return () => {
      unsubscribe();
      session.current = undefined;
      void useIPC("hightex").hightex.holdCategoryFormat?.();
    };
  }, [id]);

  useEffect(() => {
    setPendingFormat(undefined);
    setFormatCheckFailed(false);
  }, [observedCategory, observedFormat, version]);

  useEffect(() => {
    if (!observedCategory || version) return;
    const api = useIPC("hightex").hightex;
    let revision = 0;
    const check = () => {
      const request = ++revision;
      const pending = api.pendingCategoryFormat?.(observedCategory, observedFormat);
      if (!pending) {
        if (request === revision) setFormatCheckFailed(true);
        return;
      }
      void pending.then((available) => {
        if (request !== revision) return;
        setPendingFormat(available);
        setFormatCheckFailed(false);
      }).catch(() => {
        if (request === revision) setFormatCheckFailed(true);
      });
    };
    const unsubscribe = api.onCategoryFormatChanged?.(check) ?? api.onCategoriesChanged?.(check);
    check();
    return () => {
      revision++;
      unsubscribe?.();
    };
  }, [observedCategory, observedFormat, version, formatCheckRetry]);

  const applyFormat = async () => {
    if (!id || applyingFormat || editor?.view.composing) return;
    setApplyingFormat(true);
    const editable = Boolean(editor?.isEditable);
    try {
      const pending = flushDocumentChanges(id, editor, currentChapter);
      if (editable) editor?.setEditable(false, false);
      await pending;
      const applied = await DocumentCategoryFormat.prepareStored(id, HighTexDB.getInstance());
      session.current = { id, format: applied };
      setPendingFormat(undefined);
      setLoadedChapter(null);
      setLoadAttempt((attempt) => attempt + 1);
    } catch (error) {
      if (editable && !editor?.isDestroyed) editor?.setEditable(true, false);
      toast.error(error instanceof CategoryPackageUnavailable ? error.description : t("category_page.flush_failed"));
    } finally {
      setApplyingFormat(false);
    }
  };

  useEffect(() => {
    const off = Manager.app.on(
      "migrating:deprecation",
      ({ fixed, node, id }) => {
        toast.info(t("editor.inline.auto_migrating"), {
          id,
          description: t("editor.inline.auto_migrating_description", {
            count: fixed,
            node: node.type,
          }),
        });
      },
    );

    return () => {
      off();
    };
  }, []);

  useEffect(() => {
    return Manager.app.on("chapter:reload", () => {
      setEditorKey(uniqId());
    });
  }, []);

  useEffect(() => {
    const refreshIdentity = () => {
      void Document.instance?.refreshWorkspaceIdentity();
    };
    const offProfile = useIPC("profile").profile.onChange?.(refreshIdentity);
    const offSession = useIPC("session").session.onChange?.(refreshIdentity);
    return () => {
      offProfile?.();
      offSession?.();
    };
  }, []);

  useEffect(() => {
    if (sheet) return;
    let alive = true;
    const offProgress = useIPC("hightex").hightex.onCategoryPackageProgress?.((progress) => {
      if (alive) setPackageProgress(progress);
    });
    const resume = routeLocation.current.state?.chapterResume;
    const automaticResume =
      !version && resume?.documentId === id && resume?.chapter === chapter;

    const init = async () => {
      setLoadedChapter(null);
      setLoadError("");
      setFormatUnavailable(undefined);
      setPackageProgress(undefined);
      if (id && !version) await documentFiles.load(id);
      if (!alive) return;
      if (id && !version) await refreshCloudAcademic(id);
      if (!alive) return;
      await Storage.instance.waitForDocument(id!);
      if (!alive) return;
      const doc = await new Document(id!, version).warm({
        activate: false,
        forEditing: !version,
        sessionFormat: session.current?.id === id ? session.current?.format : undefined,
      });
      if (!alive) return;
      const format = doc.categoryFormat?.identity;
      await useIPC("hightex").hightex.holdCategoryFormat?.(format);
      if (!alive) return;
      session.current = { id: id!, format };
      const currentChapter = CategoryEditorNavigation.chapters(doc).find(
        (c) => c.getChapter() == (chapter ?? 1),
      );
      if (!currentChapter && (automaticResume || (!version && loadAttempt > 0))) {
        const fallback =
          doc.chapters.find((item) => item.getChapter() === "1") ??
          doc.chapters.find((item) => !item.frozen) ??
          doc.chapters[0];
        if (fallback) {
          const target = fallback.getChapter();
          const route = routeLocation.current;
          navigate(
            {
              pathname: editorChapterPath(id!, target),
              search: route.search,
              hash: route.hash,
            },
            {
              replace: true,
              state: {
                ...route.state,
                chapterResume: { documentId: id, chapter: target },
              },
            },
          );
          return;
        }
      }
      if (!currentChapter) {
        console.log("chapter not found", chapter);
        throw new ChapterNotFound(chapter);
      }
      doc.activate();
      Document.setCurrentChapter(currentChapter);
      setLoadedChapter(currentChapter);
    };

    init().catch((e) => {
      if (!alive) return;
      if (e instanceof CategoryPackageUnavailable) {
        setFormatUnavailable(e);
        return;
      }
      setLoadError(
        e instanceof ShouldNotified
          ? e.description
          : e instanceof Error
            ? e.message
            : String(e),
      );
    }).finally(() => {
      if (alive) setPackageProgress(undefined);
      offProgress?.();
    });

    return () => {
      alive = false;
      offProgress?.();
    };
  }, [id, version, chapter, loadAttempt, navigate, sheet]);

  const [showFind, setShowFind] = useState(false);
  const [showReplace, setShowReplace] = useState(false);

  const handleClose = useCallback(() => {
    setShowFind(false);
    setShowReplace(false);
  }, []);

  const handleToggleReplace = useCallback(() => {
    setShowReplace((v) => !v);
  }, []);

  const openFind = useCallback(() => {
    setShowFind(true);
    const input = document.querySelector<HTMLInputElement>("[data-find-replace] input");
    input?.focus();
    input?.select();
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        return;
      }

      if (!editor || currentChapter?.frozen || e.defaultPrevented || e.isComposing ||
        !mod || e.altKey || e.shiftKey) return;
      if (e.target instanceof Element && !e.target.closest("[data-find-replace]") &&
        e.target.closest('input, textarea, select, [role="dialog"], [role="menu"], [contenteditable="true"]:not(.tiptap)')) return;

      if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        openFind();
      }

      if (e.key.toLowerCase() === "h") {
        e.preventDefault();
        openFind();
        setShowReplace(true);
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [editor, currentChapter, openFind]);

  return (
    <div className="editor-desk min-h-0 min-w-0 flex-1 overflow-hidden">
      <div
        className={`w-full overflow-scroll h-full justify-between pt-4 ${config?.editor.scrollBar && "has-scrollbar"}`}
        id="main-scroll"
      >
        <NavBar
          writing={writing}
          onFind={openFind}
          searching={showFind}
          findReplace={
            <FindReplaceBar
              visible={showFind}
              showReplace={showReplace}
              onClose={handleClose}
              onToggleReplace={handleToggleReplace}
            />
          }
        />

        <div
          id="container"
          ref={containerRef}
          className="flex flex-col items-center py-3 space-y-2 px-5"
        >
          {currentChapter && id && <DocumentProfileNotice documentId={id} />}
          {currentChapter && formatCheckFailed && (
            <Alert variant="destructive" className="w-full max-w-[21cm]">
              <AlertTitle>{t("category_page.pending_check_failed")}</AlertTitle>
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>{t("category_page.pending_check_failed_description")}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFormatCheckRetry((attempt) => attempt + 1)}
                >
                  {t("dashboard.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {currentChapter && pendingFormat && pendingFormat.digest === deferred && (
            <Button size="sm" variant="ghost" onClick={() => setDeferred(undefined)}>
              {t("dashboard.format_version", { version: pendingFormat.resourceVersion })}
            </Button>
          )}
          {currentChapter && pendingFormat && pendingFormat.digest !== deferred && (
            <div className="flex w-full max-w-[21cm] flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
              <p role="status" className="text-sm">
                {requiresDesktopUpdate
                  ? t("category_page.desktop_update_required", { version: minimumDesktopVersion })
                  : t("category_page.update_ready", { version: pendingFormat.resourceVersion })}
              </p>
              <Button size="sm" variant="ghost" onClick={() => setDeferred(pendingFormat.digest)}>
                {t("category_page.defer")}
              </Button>
              {requiresDesktopUpdate ? <CategoryDesktopUpdateButton /> : (
                <Button size="sm" variant="outline" disabled={applyingFormat} onClick={() => void applyFormat()}>
                  {t("category_page.apply_and_reopen")}
                </Button>
              )}
            </div>
          )}
          <ContextMenuPopup />
          <ZoomUI
            zoom={zoom}
            visible={showZoomUI}
            onZoomIn={zoomIn}
            onZoomOut={zoomOut}
          />

          <div
            data-editor-canvas=""
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "top center",
            }}
          >
            {currentChapter ? (
              currentChapter.frozen ? (
                <FrozenChapter
                  key={sheet ? `${id}.${version ?? ""}.sheets` : chapterId}
                  chapter={currentChapter}
                />
              ) : (
                <EditorComponent
                  key={`${chapterId}:${editorKey}`}
                  chapter={currentChapter}
                  requestedFinding={requestedFinding}
                />
              )
            ) : loadError ? (
              <Alert variant="destructive" className="max-w-xl">
                <AlertTitle>{t("open_file.open_failed")}</AlertTitle>
                <AlertDescription>{loadError}</AlertDescription>
                <Button
                  variant="outline"
                  className="mt-3"
                  onClick={() => setLoadAttempt((attempt) => attempt + 1)}
                >
                  {t("dashboard.retry")}
                </Button>
              </Alert>
            ) : (
              <LoadingDocument
                packageError={formatUnavailable}
                packageProgress={packageProgress}
                onRetry={() => setLoadAttempt((attempt) => attempt + 1)}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const EditorComponent = ({
  chapter,
  requestedFinding,
}: {
  chapter: Chapter;
  requestedFinding?: { value: string; key: string };
}) => {
  const { setEditor } = useCurrentEditor();
  const { params, setParams } = param();
  const navigationTargets = useRef(params);
  navigationTargets.current = params;
  const { config } = useConfig();
  const key = chapter.getChapter();
  const format = chapter.document.getCustomCategoryFormat();
  const presentation = format?.presentation;
  useLayoutEffect(() => format?.mountStyle(document), [format]);
  const composite = format
    ? format.print.front.some((section) => section.content === key) ||
      (presentation !== undefined && format.print.appendix.content === key)
    : hasChapterComposition(key);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  useChapterResume(chapter, ready && !loadFailed);
  const [hasNavigationTarget, setHasNavigationTarget] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  useChapterScroll(
    chapter.getId(),
    ready && !loadFailed,
    pageRef,
    !hasNavigationTarget && !requestedFinding,
  );
  const alive = useRef(true);
  const contentError = useRef(false);
  const [navigationTarget, setNavigationTarget] = useState<string>();
  const disposeSession = useRef<() => void>();
  const extensions = useMemo(
    () => [
      ...chapter.extensions.get(config?.editor.aliasHint),
      EditorPagination,
    ],
    [chapter, config?.editor.aliasHint],
  );
  const editor = useChapterEditor(chapter, {
    extensions,

    onCreate: async ({ editor }) => {
      let initialized: boolean;
      try {
        initialized = await Manager.emit("create", {
          editor,
          chapter,
          isCurrent: () => alive.current && !contentError.current,
        });
      } catch (error) {
        if (!alive.current || editor.isDestroyed) return;
        console.error("Unable to load chapter", error);
        setLoadFailed(true);
        return;
      }
      if (!initialized || !alive.current || editor.isDestroyed) return;

      const target =
        navigationTargets.current[navigationTargets.current.length - 1];
      if (target) setParams([]);
      setHasNavigationTarget(!!target);
      setNavigationTarget(target);
      setReady(true);
      setEditor(editor);
      const contextMenu = new EditorContextMenu(editor, {
        inspect: useIPC("application").application.isDev
          ? (x, y) => useIPC("application").application.inspectElement(x, y)
          : undefined,
      });
      // Only a loaded chapter owns a session. Leave initial StrictMode cleanup
      // to useEditor, which can reuse the instance before onCreate completes.
      disposeSession.current = () => {
        contextMenu.destroy();
        // This keyed chapter won't reuse the view. Release it before
        // EditorContent resets node views and redraws the outgoing document.
        editor.destroy();
      };
    },

    onUpdate: async ({ editor }) => {
      await Manager.emit("update", {
        editor,
      });
    },

    onContentError: async (props) => {
      contentError.current = true;
      setLoadFailed(true);
      props.editor.setEditable(false);
      await useIPC("hightex").hightex.saveContentError({
        content: props.editor.getJSON(),
        fileName: `${chapter.document.id}-${chapter.getId()}.json`,
      });
      throw new EditorContentError(props.editor);
    },
    enableContentCheck: true,
  });

  useChapterTarget(
    editor,
    chapter.getId(),
    requestedFinding?.value ?? navigationTarget,
    ready,
    pageRef,
    requestedFinding?.key,
  );

  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      disposeSession.current?.();
      disposeSession.current = undefined;
      if (editor) Manager.emit("destroy", { editor });
      setEditor((current) => (current === editor ? null : current));
    };
  }, [editor, setEditor]);

  // The chapter was populated while hidden, when tables had no width budget.
  // Fit them on reveal before the first paint and pagination measurement.
  useLayoutEffect(() => {
    if (ready && editor && !editor.isDestroyed) refreshTableColumns(editor.view);
  }, [editor, ready]);

  useEffect(() => {
    if (ready && editor && !editor.isDestroyed)
      editor.commands.setEditorPagination(true);
  }, [editor, ready]);

  return (
    <>
      {!ready &&
        (loadFailed ? (
          <Alert variant="destructive" className="w-[21cm] max-w-full">
            <AlertTitle>{t("editor.error.load_failed.title")}</AlertTitle>
            <AlertDescription>
              <p>{t("editor.error.load_failed.description")}</p>
              <Button
                onClick={() => Manager.app.dispatch("chapter:reload", {})}
              >
                {t("editor.error.load_failed.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <LoadingDocument sectionTitle={chapterLabel(chapter)} />
        ))}
      <div
        id="page"
        ref={pageRef}
        hidden={!ready}
        aria-busy={!ready}
        data-hxc-paper={presentation?.digest}
        data-table-resize-guides={config?.editor?.tableResizeGuides ?? true}
        style={
          { "--start-counter": chapter.getNumber() } as React.CSSProperties
        }
        className={`page ${chapter.getHtmlClass()} rounded-md shadow-[0_8px_30px_rgba(0,0,0,0.06)]`}
      >
        <SectionCompositionEditor
          chapter={chapter}
          editor={editor}
          enabled={composite && ready}
        >
          <EditorContent
            data-tour="editor-content"
            spellCheck={config?.editor.spellCheck || false}
            lang={config?.language || "id-ID"}
            editor={editor}
          />
        </SectionCompositionEditor>
        {!composite && chapter.getDecorator()}
        <MathEditor editor={editor} />
        <BubbleMenu editor={editor} />
        <TableMenu editor={editor} />
      </div>
    </>
  );
};
