import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { useCurrentEditor } from "@/hooks/use-editor";
import { useChapterStore } from "@/hooks/use-chapter";
import { getEditorChapter } from "@/editor/event";
import { Manager } from "@/editor/manager";
import { documentSaving } from "@/editor/document/files/saving";
import {
  captureDocumentArchive,
  flushDocumentChanges,
} from "@/editor/document/files/archive";
import { Exporter } from "@/utils/htx/exporter";
import { Storage } from "@/editor/storage";
import { documentFiles } from "@/editor/document/files/source";

export const EditorFlushSlave = () => {
  const { editor } = useCurrentEditor();
  const { chapter } = useChapterStore();
  const { id } = useParams();
  const initialized = useRef<string | undefined>();
  useEffect(() => {
    if (
      !id ||
      !chapter?.document?.ready ||
      initialized.current === id ||
      !useIPC("editor").editor?.ready
    )
      return;
    const bound = editor ? getEditorChapter(editor) : undefined;
    if (!chapter.frozen && (bound !== chapter || !editor?.isEditable)) return;
    initialized.current = id;
    void (async () => {
      const initialContent = editor?.state.doc;
      // Flush real edits before tracking the committed starting archive. An
      // untouched editor keeps its generated heading/trailing block in memory.
      if (editor?.isEditable && bound === chapter)
        await Manager.emit("update", { editor });
      await Storage.instance.waitForDocument(id);
      const { buffer } = await new Exporter(id).buildExport();
      // Never mark user edits made during initialization as the clean file baseline.
      const source =
        !editor || editor.state.doc === initialContent
          ? await documentFiles.initialized(id, buffer)
          : documentFiles.fileBaseline(id);
      await documentSaving.start(id, buffer);
      await useIPC("editor").editor.ready(buffer, source);
    })().catch((error) => {
      initialized.current = undefined;
      console.error("Could not initialize archive tracking", error);
    });
  }, [id, chapter, editor]);
  useEffect(() => () => documentSaving.stop(), [id]);
  useEffect(() => {
    const off = useIPC("editor").editor?.onCloseState?.((locked) => {
      document.body.inert = locked;
    });
    return () => {
      off?.();
      document.body.inert = false;
    };
  }, []);
  useEffect(() => {
    return useIPC("editor").editor?.onFlush?.(
      (request, documentId, archive) => {
        void (async () => {
          try {
            if (id !== documentId) throw new Error("Editor document changed");
            if (!archive) {
              await flushDocumentChanges(documentId, editor, chapter);
              useIPC("editor").editor.completeFlush(request);
              return;
            }
            const captured = await captureDocumentArchive(
              documentId,
              editor,
              chapter,
            );
            const snapshot: EditorArchiveSnapshot = {
              hasPendingDetails: Boolean(captured.draft),
              buffer: captured.buffer,
              fileName: captured.fileName,
            };
            if (archive === "save") {
              const result = await documentSaving.save(captured);
              if (result.status === "saved")
                snapshot.filePath = result.filePath;
              if (result.status === "failed") throw Error(result.error.detail);
            }
            useIPC("editor").editor.completeFlush(request, undefined, snapshot);
          } catch (error) {
            useIPC("editor").editor.completeFlush(
              request,
              error instanceof Error ? error.message : String(error),
            );
          }
        })();
      },
    );
  }, [editor, chapter, id]);
  return null;
};
