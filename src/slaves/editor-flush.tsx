import { editorSession } from "@/workspaces/editor/windows";
import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { useCurrentEditor } from "@/hooks/use-editor";
import { useChapterStore } from "@/hooks/use-chapter";
import { documentFiles, documentSaving } from "@/workspaces/editor-files";
import {
  captureDocumentArchive,
  canInitializeArchive,
  captureInitialArchive,
  flushDocumentChanges,
} from "@/editor/files";

export const EditorFlushSlave = () => {
  const { editor } = useCurrentEditor();
  const { chapter } = useChapterStore();
  const { id } = useParams();
  const initialized = useRef<{ id: string }>();
  useEffect(() => () => {
    initialized.current = undefined;
    documentSaving.stop();
  }, [id]);
  useEffect(() => {
    const session = editorSession();
    if (
      !id ||
      !chapter?.document?.ready ||
      chapter.getDocumentId() !== id ||
      initialized.current?.id === id ||
      !session?.ready
    )
      return;
    if (!canInitializeArchive(editor, chapter)) return;
    // The native file session survives chapter switches, even while starting.
    const attempt = { id };
    initialized.current = attempt;
    const current = () => initialized.current === attempt;
    void (async () => {
      const archive = await captureInitialArchive(editor, chapter, current);
      if (!archive || !current()) return;
      const { buffer, unchanged } = archive;
      const source = unchanged
        ? await documentFiles.initialized(id, buffer)
        : documentFiles.fileBaseline(id);
      if (!current()) return;
      await documentSaving.start(id, buffer);
      if (current()) await session.ready(buffer, source);
    })().catch((error) => {
      if (!current()) return;
      initialized.current = undefined;
      console.error("Could not initialize archive tracking", error);
    });
  }, [id, chapter, editor]);
  useEffect(() => {
    const off = editorSession()?.onCloseState?.((locked) => {
      document.body.inert = locked;
    });
    return () => {
      off?.();
      document.body.inert = false;
    };
  }, []);
  useEffect(() => {
    const session = editorSession();
    if (!session) return;
    return session.onFlush?.(
      (request, documentId, archive) => {
        void (async () => {
          try {
            if (id !== documentId) throw new Error("Editor document changed");
            if (!archive) {
              await flushDocumentChanges(documentId, editor, chapter);
              session.completeFlush(request);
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
            session.completeFlush(request, undefined, snapshot);
          } catch (error) {
            session.completeFlush(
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
