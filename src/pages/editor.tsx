import { EditorContent, DiagramEditor, MathEditor, TableMenu, useEditingChapter } from "@/editor/react";
import {
  EditorSession,
  chapterLabel,
  paginationReport,
  type Chapter,
} from "@/editor/session";
import { chapterReadingPosition } from "@/editor/navigation";
import { editorNotifications } from "@/editor/notifications";
import { desktopEditorHost } from "@/workspaces/editor-session";
import { editorCatalog } from "@/workspaces/editor/catalog";
import { onAuthorChange } from "@/workspaces/editor/identity";
import { editorDiagnostics } from "@/workspaces/editor/diagnostics";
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
import { useProtectedEditing } from "@/components/editor/protected-editing";
import { NavBar } from "../components/editor/navbar";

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

import { useZoom } from "../hooks/use-zoom";
import { useCurrentEditor } from "../hooks/use-editor";
import { useChapterScroll } from "@/hooks/use-chapter-scroll";
import { ContextMenuPopup } from "@/components/context-menu";
import { FindReplaceBar } from "@/components/editor/find-replace-bar";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { SectionCompositionEditor } from "@/components/editor/section-composition-editor";
import { hasChapterComposition } from "@/document-engine/adapters/editor-composition";
import { useChapterResume } from "@/hooks/use-chapter-resume";
import { editorChapterPath } from "@/workspaces/editor-navigation";
import { decodeScannerDiagnostic } from "@/scanner/navigation";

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
  const { zoom, showZoomUI, containerRef, zoomIn, zoomOut, resetZoom } = useZoom();

  const { id, version, chapter } = useParams<EditorParams>();
  const navigate = useNavigate();
  const location = useLocation();
  const routeLocation = useRef(location);
  routeLocation.current = location;
  const session = useMemo(() => new EditorSession(id!, desktopEditorHost), [id]);
  const [loadedChapter, setLoadedChapter] = useState<Chapter | null>(null);
  const [loadError, setLoadError] = useState("");
  const [formatUnavailable, setFormatUnavailable] = useState<CategoryPackageUnavailable>();
  const [packageProgress, setPackageProgress] = useState<CategoryPackageProgress>();
  const [formatCheckFailed, setFormatCheckFailed] = useState(false);
  const [formatCheckRetry, setFormatCheckRetry] = useState(0);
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
  const blockEdit = useProtectedEditing(editor, writing?.review);
  const [, refreshMetadata] = useState(0);
  const chapterId = `${id}.${chapter ?? "1"}${version ? `.${version}` : ""}`;
  const sheet = loadedChapter ? session.sheet(chapterId) : undefined;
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

  useLayoutEffect(() => () => session.close(), [session]);

  useLayoutEffect(() => {
    if (sheet && session.selectSheet(sheet) && sheet !== loadedChapter)
      setLoadedChapter(sheet);
  }, [session, loadedChapter, sheet]);

  useEffect(() => {
    if (!observedDocument) return;
    return session.observe(
      () => {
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
  }, [session, observedDocument]);

  useEffect(() => {
    return editorNotifications.on("document:category-switched", ({ document }) => {
      if (document.id !== id) return;
      session.categoryChanged(document.categoryFormat);
      setLoadedChapter(null);
      setLoadAttempt((attempt) => attempt + 1);
    });
  }, [id, session]);

  useEffect(() => {
    setPendingFormat(undefined);
    setFormatCheckFailed(false);
  }, [observedCategory, observedFormat, version]);

  useEffect(() => {
    if (!observedCategory || version) return;
    let revision = 0;
    const check = () => {
      const request = ++revision;
      const pending = editorCatalog.pending(observedCategory, observedFormat);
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
    const unsubscribe = editorCatalog.onFormatChange(check);
    check();
    return () => {
      revision++;
      unsubscribe?.();
    };
  }, [observedCategory, observedFormat, version, formatCheckRetry]);

  const applyFormat = async () => {
    if (!currentChapter || applyingFormat) return;
    setApplyingFormat(true);
    try {
      if (!await session.applyFormat(editor, currentChapter)) return;
      setPendingFormat(undefined);
      setLoadedChapter(null);
      setLoadAttempt((attempt) => attempt + 1);
    } catch (error) {
      toast.error(error instanceof CategoryPackageUnavailable ? error.description : t("category_page.flush_failed"));
    } finally {
      setApplyingFormat(false);
    }
  };

  useEffect(() => {
    const off = editorNotifications.on(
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
    return editorNotifications.on("chapter:reload", () => {
      setEditorKey(uniqId());
    });
  }, []);

  useEffect(() => onAuthorChange(() => {
    void session.refreshIdentity();
  }), [session]);

  useLayoutEffect(() => {
    if (sheet) return;
    let alive = true;
    let offProgress = editorCatalog.onProgress((progress) => {
      if (alive) setPackageProgress(progress);
    });
    const stopProgress = () => {
      offProgress?.();
      offProgress = undefined;
    };
    const resume = routeLocation.current.state?.chapterResume;
    const automaticResume =
      !version && resume?.documentId === id && resume?.chapter === chapter;

    const init = async () => {
      setLoadedChapter(null);
      setLoadError("");
      setFormatUnavailable(undefined);
      setPackageProgress(undefined);
      const result = await session.open({
        chapter,
        version,
        allowFallback: automaticResume || (!version && loadAttempt > 0),
      });
      if (!alive || !result) return;
      if ("redirect" in result) {
        const route = routeLocation.current;
        navigate(
          {
            pathname: editorChapterPath(session.id, result.redirect),
            search: route.search,
            hash: route.hash,
          },
          {
            replace: true,
            state: {
              ...route.state,
              chapterResume: { documentId: session.id, chapter: result.redirect },
            },
          },
        );
        return;
      }
      setLoadedChapter(result.chapter);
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
      stopProgress();
    });

    return () => {
      alive = false;
      stopProgress();
    };
  }, [id, version, chapter, loadAttempt, navigate, sheet, session]);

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
    if (!editor || editor.isDestroyed || editor.view.composing) return;
    if (!document.activeElement?.closest("[data-find-replace]")) {
      editor.commands.searchSelection();
    }
    setShowFind(true);
    const input = document.querySelector<HTMLInputElement>("[data-find-replace] input");
    if (input) requestAnimationFrame(() => input.select());
  }, [editor]);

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
          blockEdit={blockEdit}
          onFind={openFind}
          searching={showFind}
          findReplace={
            <FindReplaceBar
              blockEdit={blockEdit}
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
            onReset={resetZoom}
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
  const [navigationTarget, setNavigationTarget] = useState<string>();
  const pageRef = useRef<HTMLDivElement>(null);
  const { editor, ready, loadFailed } = useEditingChapter(chapter, {
    aliasHint: config?.editor.aliasHint,
    diagnostics: editorDiagnostics,
    onReady(editor) {
      const targets = navigationTargets.current;
      const target = targets[targets.length - 1];
      if (target) setParams([]);
      setNavigationTarget(target);
      setEditor(editor);
      return () => setEditor((current) => current === editor ? null : current);
    },
  });

  useChapterResume(chapter, ready && !loadFailed);
  useChapterScroll(
    chapter.getId(),
    ready && !loadFailed,
    pageRef,
    !navigationTarget && !requestedFinding,
  );
  useChapterTarget(
    editor,
    chapter.getId(),
    requestedFinding?.value ?? navigationTarget,
    ready,
    pageRef,
    requestedFinding?.key,
  );

  return (
    <>
      {!ready &&
        (loadFailed ? (
          <Alert variant="destructive" className="w-[21cm] max-w-full">
            <AlertTitle>{t("editor.error.load_failed.title")}</AlertTitle>
            <AlertDescription>
              <p>{t("editor.error.load_failed.description")}</p>
              <Button
                onClick={() => editorNotifications.dispatch("chapter:reload", {})}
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
        <DiagramEditor editor={editor} />
        <MathEditor editor={editor} />
        <BubbleMenu editor={editor} />
        <TableMenu editor={editor} />
      </div>
    </>
  );
};
