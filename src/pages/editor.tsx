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
import { NavBar } from "../components/editor/navbar";
import { EditorContent, useEditor } from "@tiptap/react";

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
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";
import { toast } from "sonner";
import { FrozenChapter } from "@/components/editor/non-tiptap-editor/frozen-chapter";
import { BubbleMenu } from "@/components/editor/bubble-menu";
import { useConfig } from "@/hooks/use-config";
import { CommentSlave } from "@/slaves/comment-slave";
import { uniqId } from "@/utils/uniq-id";
import { ZoomUI } from "@/components/editor/zoom-ui";
import { LoadingDocument } from "@/components/editor/loading-document";
import { DocumentProfileNotice } from "@/components/editor/document-profile-notice";
import { documentFiles } from "@/editor/document/files/source";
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
  return <DocumentEditor />;
};

const DocumentEditor: React.FC = () => {
  const { zoom, showZoomUI, containerRef, zoomIn, zoomOut } = useZoom();

  const { id, version, chapter } = useParams<EditorParams>();
  const navigate = useNavigate();
  const location = useLocation();
  const routeLocation = useRef(location);
  routeLocation.current = location;
  const [loadedChapter, setLoadedChapter] = useState<Chapter | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [, refreshMetadata] = useState(0);
  const chapterId = `${id}.${chapter ?? "1"}${version ? `.${version}` : ""}`;
  const currentChapter =
    loadedChapter?.getId() === chapterId ? loadedChapter : null;
  const requestedFinding = useMemo(() => {
    const query = new URLSearchParams(location.search),
      value = query.get("diagnostic");
    if (!value || decodeScannerDiagnostic(value)?.chapterId !== chapterId)
      return;
    return { value, key: query.get("request") ?? value };
  }, [location.search, chapterId]);
  const { config } = useConfig();

  const [editorKey, setEditorKey] = useState(uniqId());

  useEffect(() => {
    if (!currentChapter) return;
    const observer = new DocumentMetadataObserver(
      currentChapter.document,
      () => {
        Chapter.setInstance(currentChapter);
        refreshMetadata((revision) => revision + 1);
        setLoadError("");
      },
      (error) => {
        setLoadError(error instanceof Error ? error.message : String(error));
        const report = paginationReport(
          error,
          `Refreshing document metadata ${currentChapter.getDocumentId()}`,
        );
        if (report) throw report;
        toast.error(t("open_file.open_failed"), {
          description: error instanceof Error ? error.message : String(error),
        });
      },
    );
    return () => observer.stop();
  }, [currentChapter]);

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
    let alive = true;
    const resume = routeLocation.current.state?.chapterResume;
    const automaticResume =
      !version && resume?.documentId === id && resume?.chapter === chapter;

    const init = async () => {
      setLoadedChapter(null);
      setLoadError("");
      if (id && !version) await documentFiles.load(id);
      if (!alive) return;
      if (id && !version) await refreshCloudAcademic(id);
      if (!alive) return;
      await Storage.instance.waitForDocument(id!);
      if (!alive) return;
      const doc = await new Document(id!, version).warm({
        activate: false,
        forEditing: !version,
      });
      if (!alive) return;
      const currentChapter = doc.chapters.find(
        (c) => c.getChapter() == (chapter ?? 1),
      );
      if (!currentChapter && automaticResume) {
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
      setLoadError(
        e instanceof ShouldNotified
          ? e.description
          : e instanceof Error
            ? e.message
            : String(e),
      );
    });

    return () => {
      alive = false;
    };
  }, [id, version, chapter, loadAttempt, navigate]);

  const [showFind, setShowFind] = useState(false);
  const [showReplace, setShowReplace] = useState(false);

  const handleClose = useCallback(() => {
    setShowFind(false);
    setShowReplace(false);
  }, []);

  const handleToggleReplace = useCallback(() => {
    setShowReplace((v) => !v);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        return;
      }

      if (mod && e.key === "f") {
        e.preventDefault();
        setShowFind(true);
      }

      if (mod && e.key === "h") {
        e.preventDefault();
        setShowFind(true);
        setShowReplace(true);
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-hidden bg-[#f1f3f5] dark:bg-black">
      <div
        className={`w-full overflow-scroll h-full justify-between pt-4 ${config?.editor.scrollBar && "has-scrollbar"}`}
        id="main-scroll"
      >
        <NavBar />

        <div
          id="container"
          ref={containerRef}
          className="flex flex-col items-center py-3 space-y-2 px-5"
        >
          {currentChapter && id && <DocumentProfileNotice documentId={id} />}
          <ContextMenuPopup />
          <FindReplaceBar
            visible={showFind}
            showReplace={showReplace}
            onClose={handleClose}
            onToggleReplace={handleToggleReplace}
          />
          <ZoomUI
            zoom={zoom}
            visible={showZoomUI}
            onZoomIn={zoomIn}
            onZoomOut={zoomOut}
          />

          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "top center",
            }}
          >
            {currentChapter ? (
              currentChapter.frozen ? (
                <FrozenChapter key={chapterId} />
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
              <LoadingDocument />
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
  const composite = hasChapterComposition(chapter.getChapter());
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
  const commitTimer = useRef<ReturnType<typeof setTimeout>>();
  const [navigationTarget, setNavigationTarget] = useState<string>();
  const removeListeners = useRef<() => void>();
  const extensions = useMemo(
    () => [
      ...chapter.extensions.get(config?.editor.aliasHint),
      EditorPagination,
    ],
    [chapter, config?.editor.aliasHint],
  );
  const editor = useEditor({
    content: "",
    editable: false,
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
      const onInput = () => {
        clearTimeout(commitTimer.current);
        commitTimer.current = setTimeout(() => {
          if (!alive.current) return;
          Manager.app.dispatch("chapter:commit", {
            chapter,
          });
        }, 800);
      };
      const contextMenu = new EditorContextMenu(editor, {
        inspect: useIPC("application").application.isDev
          ? (x, y) => useIPC("application").application.inspectElement(x, y)
          : undefined,
      });
      const root = editor.view.dom;
      root.addEventListener("input", onInput);
      removeListeners.current = () => {
        root.removeEventListener("input", onInput);
        contextMenu.destroy();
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
      console.log(props.editor.getJSON(), props.error);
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
      clearTimeout(commitTimer.current);
      removeListeners.current?.();
      if (editor) Manager.emit("destroy", { editor });
      setEditor((current) => (current === editor ? null : current));
    };
  }, [editor, setEditor]);

  useEffect(() => {
    if (ready && editor && !editor.isDestroyed)
      editor.commands.setEditorPagination(true);
  }, [editor, ready]);

  return (
    <>
      {!ready &&
        (loadFailed ? (
          <Alert className="w-[21cm] max-w-full">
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
          <LoadingDocument />
        ))}
      <div
        id="page"
        ref={pageRef}
        hidden={!ready}
        aria-busy={!ready}
        data-table-resize-guides={config?.editor?.tableResizeGuides ?? true}
        style={
          { "--start-counter": chapter.getNumber() } as React.CSSProperties
        }
        className={`page ${chapter.getHtmlClass()} bg-white dark:bg-neutral-900! rounded-md shadow-[0_8px_30px_rgba(0,0,0,0.06)]`}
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
        <BubbleMenu editor={editor} />
        <TableMenu editor={editor} />
        <CommentSlave />
      </div>
    </>
  );
};
